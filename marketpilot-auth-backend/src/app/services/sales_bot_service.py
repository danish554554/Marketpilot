from datetime import datetime, timezone
import hashlib
import hmac
import json
import logging
import re
from typing import Any
from uuid import uuid4

import httpx

from app.config import get_settings
from app.services.gemini_service import GeminiService
from app.services.learning_service import LearningService
from app.services.meta_graph_service import GRAPH_API_BASE, MetaGraphService
from app.supabase_client import get_service_client

logger = logging.getLogger("marketpilot.sales_bot")

# Per-workspace sales bot configuration & event history
_BOT_CONFIG: dict[str, dict[str, Any]] = {}
_BOT_EVENTS: dict[str, list[dict[str, Any]]] = {}

DEFAULT_TRIGGER_KEYWORDS = [
    "price", "rate", "cost", "kitne", "qeemat", "pp", "order", "link",
    "buy", "mangwana", "cod", "delivery", "available", "warranty", "details", "dm",
]


class SalesBotService:
    """
    Phase 2 Instant Sales Automation Engine (Meta Webhooks + Comment-to-DM Bot).
    - Listens to real-time Instagram & Facebook comments and DMs
    - Detects buyer intent (price_inquiry, order_link, trust_warranty, spam)
    - Matches the right product from Supabase catalog
    - Sends friendly public comment reply + high-converting private DM with COD/order link
    - Logs high-intent signals into LearningService to reinforce winning hooks
    """

    @classmethod
    def get_settings_for_workspace(cls, workspace_id: str) -> dict[str, Any]:
        ws_id = str(workspace_id)
        if ws_id not in _BOT_CONFIG:
            _BOT_CONFIG[ws_id] = {
                "auto_reply_enabled": False,  # Safe default: dry-run/preview until user toggles Live Auto-Reply ON
                "comment_to_dm_enabled": True,
                "spam_auto_hide": True,
                "order_link": "https://marketpilot-iota.vercel.app",
                "whatsapp_number": "",
                "trigger_keywords": list(DEFAULT_TRIGGER_KEYWORDS),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        return _BOT_CONFIG[ws_id]

    @classmethod
    def update_settings_for_workspace(cls, workspace_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        cfg = cls.get_settings_for_workspace(workspace_id)
        for key in ("auto_reply_enabled", "comment_to_dm_enabled", "spam_auto_hide", "order_link", "whatsapp_number", "trigger_keywords"):
            if key in updates and updates[key] is not None:
                cfg[key] = updates[key]
        cfg["updated_at"] = datetime.now(timezone.utc).isoformat()
        return cfg

    @classmethod
    def get_events(cls, workspace_id: str, limit: int = 25) -> list[dict[str, Any]]:
        return _BOT_EVENTS.get(str(workspace_id), [])[:limit]

    @classmethod
    def verify_meta_signature(cls, raw_body: bytes, signature_header: str | None) -> bool:
        app_secret = get_settings().meta_app_secret
        if not app_secret or not app_secret.strip():
            # Signature check is skipped if META_APP_SECRET is not configured
            return True
        if not signature_header or not signature_header.startswith("sha256="):
            return False
        expected = hmac.new(app_secret.strip().encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        received = signature_header.split("sha256=", 1)[1].strip()
        return hmac.compare_digest(expected, received)

    @classmethod
    def detect_intent(cls, text: str) -> str:
        lower = (text or "").lower()
        spam_terms = ["http://", "bit.ly", "crypto", "forex", "whatsapp me for profit", "sugar daddy", "click my bio for free"]
        if any(t in lower for t in spam_terms):
            return "spam"
        if any(k in lower for k in ["price", "rate", "cost", "kitne", "qeemat", "how much", "pp", "pkr", "rs"]):
            return "price_inquiry"
        if any(k in lower for k in ["order", "buy", "link", "mangwana", "book", "chahiye", "send", "address", "cod"]):
            return "order_link"
        if any(k in lower for k in ["original", "warranty", "check", "quality", "fake", "return", "guarantee"]):
            return "trust_warranty"
        return "general_inquiry"

    @classmethod
    def _match_product(cls, workspace_id: str | None, text: str, post_caption: str = "") -> dict[str, Any]:
        combined = f"{text} {post_caption}".lower()
        prods: list[dict[str, Any]] = []
        try:
            client = get_service_client()
            q = client.table("products").select("id,workspace_id,name,price,description,features,pain_points")
            if workspace_id:
                q = q.eq("workspace_id", str(workspace_id))
            res = q.limit(20).execute()
            prods = res.data or []
            if not prods and workspace_id:
                res = client.table("products").select("id,workspace_id,name,price,description,features,pain_points").limit(10).execute()
                prods = res.data or []
        except Exception:
            pass

        if not prods:
            return {
                "id": None,
                "name": "Featured Store Product",
                "price": 2499,
                "features": ["Verified quality", "7-day replacement warranty"],
            }

        # Score products by keyword overlap with comment + post caption
        best_prod = prods[0]
        best_score = -1
        for p in prods:
            pname = (p.get("name") or "").lower()
            words = [w for w in re.split(r"[^a-z0-9]+", pname) if len(w) >= 3]
            score = sum(1 for w in words if w in combined)
            if score > best_score:
                best_score = score
                best_prod = p
        return best_prod

    @classmethod
    def craft_replies(
        cls,
        incoming_text: str,
        intent: str,
        product: dict[str, Any],
        bot_cfg: dict[str, Any],
        is_comment: bool = True,
    ) -> tuple[str, str]:
        if intent == "spam":
            return "", ""

        raw_name = product.get("name") or "our product"
        short_name = re.split(r"\s*[-|,(]\s*", raw_name)[0].strip()[:45]
        price_val = product.get("price")
        price_str = f"Rs. {int(float(price_val)):,}" if price_val else "Special Launch Offer"
        feats = product.get("features") or []
        feat_1 = str(feats[0]).split(",")[0].strip() if feats else "Original verified quality"
        order_link = (bot_cfg.get("order_link") or "https://marketpilot-iota.vercel.app").strip()
        wa_num = (bot_cfg.get("whatsapp_number") or "").strip()
        contact_line = f"WhatsApp: {wa_num}" if wa_num else f"Order Link: {order_link}"

        # Try Gemini AI for natural, personalized reply matching the buyer's exact question
        client = GeminiService.get_client()
        if client:
            try:
                from google.genai import types
                prompt = (
                    f"Customer {('comment' if is_comment else 'DM')}: \"{incoming_text}\"\n"
                    f"Detected Intent: {intent}\n"
                    f"Matched E-Commerce Product: {short_name}\n"
                    f"Price: {price_str}\n"
                    f"Top Feature: {feat_1}\n"
                    f"Store Contact/Order Info: {contact_line}\n\n"
                    "Write 2 short, warm, conversion-focused replies in natural Roman Urdu/English mix (Pakistani D2C store tone):\n"
                    "1. 'comment_reply': 1 short sentence public comment reply telling them we sent details to their DM (empty string if this was already a DM).\n"
                    "2. 'dm_message': A friendly 3-line private DM giving exact price, 7-day open-parcel check warranty + Cash on Delivery reassurance, and asking for Name/Address/Phone or tapping the order link.\n"
                    "Return JSON: {\"comment_reply\": \"...\", \"dm_message\": \"...\"}"
                )
                for m_name in [GeminiService.get_model_name(), "gemini-2.5-flash", "gemini-2.0-flash"]:
                    try:
                        resp = client.models.generate_content(
                            model=m_name,
                            contents=prompt,
                            config=types.GenerateContentConfig(response_mime_type="application/json", temperature=0.5),
                        )
                        if resp and resp.text:
                            parsed = json.loads(resp.text)
                            c_rep = (parsed.get("comment_reply") or "").strip()
                            dm_msg = (parsed.get("dm_message") or "").strip()
                            if dm_msg:
                                return (c_rep if is_comment else ""), dm_msg
                    except Exception:
                        continue
            except Exception as exc:
                logger.debug(f"SalesBot Gemini reply fallback: {exc}")

        # Crisp grounded fallback
        comment_reply = ""
        if is_comment:
            if intent == "trust_warranty":
                comment_reply = f"Assalam-o-Alaikum! 100% original {short_name} hai with 7-day check warranty — DM check karein, details bhej di hain! ✅"
            else:
                comment_reply = f"Assalam-o-Alaikum! Check your DM / Inbox — {short_name} ki price aur Cash on Delivery order details bhej di hain! ✨"

        dm_message = (
            f"Assalam-o-Alaikum! 🌟 Thanks for asking about **{short_name}**.\n\n"
            f"💰 Price: **{price_str}** (with {feat_1})\n"
            f"📦 **Cash on Delivery** poore Pakistan mein available hai + **7-Day Open Parcel Check Warranty** (rider ke samne check karke payment dein!).\n\n"
            f"Order confirm karne ke liye apna **Name, Phone & Delivery Address** yahan bhej dein ya link use karein:\n👉 {contact_line}"
        )
        return comment_reply, dm_message

    @classmethod
    def _execute_meta_reply(
        cls,
        platform: str,
        event_type: str,
        comment_id: str | None,
        sender_id: str | None,
        comment_reply: str,
        dm_message: str,
        intent: str,
        bot_cfg: dict[str, Any],
    ) -> str:
        token = MetaGraphService._get_token()
        if not token or not bot_cfg.get("auto_reply_enabled"):
            return "simulated_ready"

        try:
            with httpx.Client(timeout=10.0) as client:
                if intent == "spam" and bot_cfg.get("spam_auto_hide") and comment_id:
                    r = client.post(
                        f"{GRAPH_API_BASE}/{comment_id}",
                        params={"is_hidden": "true", "access_token": token},
                    )
                    return "spam_hidden_live" if r.status_code == 200 else f"meta_err_{r.status_code}"

                did_reply = False
                # 1. Public Comment Reply
                if event_type == "comment" and comment_id and comment_reply:
                    r = client.post(
                        f"{GRAPH_API_BASE}/{comment_id}/replies",
                        data={"message": comment_reply, "access_token": token},
                    )
                    if r.status_code in (200, 201):
                        did_reply = True

                # 2. Private DM Reply (Instagram Private Reply from Comment ID or Messenger/IG DM to sender_id)
                if dm_message and bot_cfg.get("comment_to_dm_enabled", True):
                    assets = MetaGraphService.discover_assets(token)
                    if platform == "instagram" and assets.get("ig_user_id"):
                        recipient = {"comment_id": comment_id} if (event_type == "comment" and comment_id) else {"id": sender_id}
                        if recipient.get("comment_id") or recipient.get("id"):
                            r = client.post(
                                f"{GRAPH_API_BASE}/{assets['ig_user_id']}/messages",
                                json={"recipient": recipient, "message": {"text": dm_message}},
                                params={"access_token": token},
                            )
                            if r.status_code in (200, 201):
                                did_reply = True
                    elif platform == "facebook" and sender_id:
                        r = client.post(
                            f"{GRAPH_API_BASE}/me/messages",
                            json={"recipient": {"id": sender_id}, "message": {"text": dm_message}},
                            params={"access_token": token},
                        )
                        if r.status_code in (200, 201):
                            did_reply = True

                return "replied_live" if did_reply else "meta_api_pending"
        except Exception as exc:
            logger.warning(f"Meta SalesBot execution error: {exc}")
            return "meta_api_error"

    @classmethod
    def process_interaction(
        cls,
        workspace_id: str,
        platform: str,
        event_type: str,
        text: str,
        sender_name: str = "Shopper",
        sender_id: str | None = None,
        comment_id: str | None = None,
        post_caption: str = "",
        is_simulation: bool = False,
    ) -> dict[str, Any]:
        ws_id = str(workspace_id)
        bot_cfg = cls.get_settings_for_workspace(ws_id)
        intent = cls.detect_intent(text)
        product = cls._match_product(ws_id if ws_id != "default" else None, text, post_caption)

        comment_reply, dm_message = cls.craft_replies(
            incoming_text=text,
            intent=intent,
            product=product,
            bot_cfg=bot_cfg,
            is_comment=(event_type == "comment"),
        )

        if is_simulation:
            exec_status = "spam_flagged" if intent == "spam" else "simulated_ready"
        else:
            exec_status = cls._execute_meta_reply(
                platform=platform,
                event_type=event_type,
                comment_id=comment_id,
                sender_id=sender_id,
                comment_reply=comment_reply,
                dm_message=dm_message,
                intent=intent,
                bot_cfg=bot_cfg,
            )

        # Closed-loop learning: high-intent buyer comments teach the agent which product/post wins
        if intent in ("price_inquiry", "order_link", "trust_warranty") and ws_id != "default":
            LearningService.record_signal(
                workspace_id=ws_id,
                signal_type="approved",
                product_name=product.get("name"),
                channel=platform,
                funnel_stage="bofu",
                hook_text=post_caption[:140] or f"High-intent {intent}: {text[:80]}",
                notes=f"SalesBot captured {intent} on {platform}",
            )

        event = {
            "id": str(uuid4()),
            "platform": platform,
            "event_type": event_type,
            "sender_name": sender_name,
            "incoming_text": text,
            "intent": intent,
            "matched_product": product.get("name"),
            "matched_price": product.get("price"),
            "comment_reply": comment_reply,
            "dm_message": dm_message,
            "execution_status": exec_status,
            "is_simulation": is_simulation,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        _BOT_EVENTS.setdefault(ws_id, []).insert(0, event)
        _BOT_EVENTS[ws_id] = _BOT_EVENTS[ws_id][:40]
        return event

    @classmethod
    def handle_webhook_payload(cls, payload: dict[str, Any]) -> list[dict[str, Any]]:
        """Parses incoming Instagram / Facebook Page webhook payloads from Meta."""
        obj = (payload.get("object") or "").lower()
        platform = "instagram" if obj == "instagram" else "facebook"
        handled: list[dict[str, Any]] = []

        # Resolve workspace owner if any active workspace exists
        ws_id = "default"
        try:
            res = get_service_client().table("business_workspaces").select("id").limit(1).execute()
            if res and res.data:
                ws_id = str(res.data[0]["id"])
        except Exception:
            pass

        for entry in (payload.get("entry") or []):
            # 1. Instagram / FB Comments under 'changes'
            for change in (entry.get("changes") or []):
                field = change.get("field")
                val = change.get("value") or {}
                if field == "comments" or (field == "feed" and val.get("item") == "comment"):
                    text = val.get("text") or val.get("message") or ""
                    comment_id = val.get("id") or val.get("comment_id")
                    from_obj = val.get("from") or {}
                    sender_id = from_obj.get("id")
                    sender_name = from_obj.get("username") or from_obj.get("name") or "Customer"
                    if text:
                        handled.append(
                            cls.process_interaction(
                                workspace_id=ws_id,
                                platform=platform,
                                event_type="comment",
                                text=text,
                                sender_name=sender_name,
                                sender_id=sender_id,
                                comment_id=comment_id,
                                post_caption=(val.get("media") or {}).get("caption", ""),
                            )
                        )

            # 2. Direct Messages under 'messaging'
            for msg_ev in (entry.get("messaging") or []):
                message = msg_ev.get("message") or {}
                if message.get("is_echo"):
                    continue
                text = message.get("text") or ""
                sender_id = (msg_ev.get("sender") or {}).get("id")
                if text and sender_id:
                    handled.append(
                        cls.process_interaction(
                            workspace_id=ws_id,
                            platform=platform,
                            event_type="dm",
                            text=text,
                            sender_name=f"User {sender_id[-4:]}",
                            sender_id=sender_id,
                        )
                    )
        return handled
