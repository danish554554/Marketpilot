from datetime import datetime, timezone
import logging
from typing import Any
from uuid import uuid4

from app.services.learning_service import LearningService
from app.services.meta_graph_service import MetaGraphService
from app.supabase_client import get_service_client

logger = logging.getLogger("marketpilot.agent_loop")

# In-memory workspace state cache (backed by Supabase ai_generation_logs for persistence)
_AGENT_STATE: dict[str, dict[str, Any]] = {}
_MANUAL_ORGANIC_VIDEOS: dict[str, list[dict[str, Any]]] = {}


class AgentLoopService:
    """
    Phase 1 Autonomous E-Commerce Agent Loop:
    OBSERVE (Meta IG/FB Insights + Ads + Manual Organic Tracker + Catalog + Trends)
      -> THINK (Score organic winners, detect bleeding ads, pick next viral hook)
      -> ACT (Human-in-the-loop Approve/Reject Action Queue + Paid Ad Boost Wrapper)
      -> LEARN (Feed outcomes into LearningService in Supabase)
    """

    @classmethod
    def log_organic_video(
        cls,
        workspace_id: str,
        product_name: str,
        platform: str,
        hook_preview: str,
        views: int = 0,
        likes: int = 0,
        comments: int = 0,
        shares: int = 0,
        saved: int = 0,
        permalink: str | None = None,
    ) -> dict[str, Any]:
        ws_id = str(workspace_id)
        engagement = likes + (comments * 3) + (saved * 4) + (shares * 5)
        eng_rate = round((engagement / max(views, 1)) * 100, 2) if views > 0 else 0.0
        virality_score = min(
            100,
            int(
                min(40, views / 250)
                + min(30, eng_rate * 3)
                + min(30, (comments * 2) + (shares * 3) + (saved * 2))
            ),
        )
        video = {
            "id": str(uuid4()),
            "platform": platform.lower().strip(),
            "product_name": product_name.strip(),
            "hook_preview": hook_preview.strip()[:140],
            "permalink": permalink,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "views": views,
            "likes": likes,
            "comments": comments,
            "saved": saved,
            "shares": shares,
            "engagement_rate": eng_rate,
            "virality_score": virality_score,
            "ready_to_boost": virality_score >= 60 or views >= 3000 or comments >= 10,
            "source": "manual_tracker",
        }
        _MANUAL_ORGANIC_VIDEOS.setdefault(ws_id, []).insert(0, video)
        _MANUAL_ORGANIC_VIDEOS[ws_id] = _MANUAL_ORGANIC_VIDEOS[ws_id][:40]

        if video["ready_to_boost"]:
            LearningService.record_signal(
                workspace_id=ws_id,
                signal_type="winner",
                product_name=product_name,
                channel=platform,
                funnel_stage="tofu",
                hook_text=hook_preview,
                notes=f"Organic winner detected: {views} views, {comments} comments, score {virality_score}/100",
            )

        return video

    @classmethod
    def run_cycle(cls, workspace_id: str, access_token: str | None = None) -> dict[str, Any]:
        ws_id = str(workspace_id)
        now_iso = datetime.now(timezone.utc).isoformat()

        # ── 1. OBSERVE ───────────────────────────────────────────────────────
        meta_assets = MetaGraphService.discover_assets(access_token)
        ig_media = MetaGraphService.fetch_instagram_media_with_insights(
            ig_user_id=meta_assets.get("ig_user_id"),
            access_token=access_token,
            limit=10,
        )
        fb_posts = MetaGraphService.fetch_facebook_page_posts(
            page_id=meta_assets.get("page_id"),
            access_token=access_token,
            limit=6,
        )
        ad_campaigns = MetaGraphService.fetch_ad_account_insights(
            ad_account_id=meta_assets.get("ad_account_id"),
            access_token=access_token,
            limit=6,
        )
        manual_videos = _MANUAL_ORGANIC_VIDEOS.get(ws_id, [])
        all_organic = sorted(
            ig_media + fb_posts + manual_videos,
            key=lambda x: x.get("virality_score", 0),
            reverse=True,
        )

        # Fetch top margin product from Supabase
        hero_product: dict[str, Any] | None = None
        try:
            prod_res = (
                get_service_client()
                .table("products")
                .select("id,name,price,cost_price,stock_quantity")
                .eq("workspace_id", ws_id)
                .limit(10)
                .execute()
            )
            prods = prod_res.data or []
            if prods:
                prods.sort(
                    key=lambda p: (float(p.get("price") or 0) - float(p.get("cost_price") or 0)),
                    reverse=True,
                )
                hero_product = prods[0]
        except Exception:
            pass

        learned = LearningService.get_learned_insights(ws_id)

        # ── 2. THINK (Generate Concrete Agent Actions) ───────────────────────
        actions: list[dict[str, Any]] = []

        # A. Organic Winner -> Boost as Paid Ad
        winners = [v for v in all_organic if v.get("ready_to_boost")]
        for win in winners[:2]:
            prod_label = win.get("product_name") or (hero_product.get("name") if hero_product else "Hero Product")
            actions.append({
                "id": str(uuid4()),
                "action_type": "boost_organic_winner",
                "stage": "ACT · Paid Boost",
                "title": f"Boost Winning {win.get('platform', 'Instagram').title()} Video",
                "reason": (
                    f"Observed {win.get('views', 0):,} views, {win.get('comments', 0)} comments, and "
                    f"{win.get('shares', 0)} shares (Virality Score {win.get('virality_score', 0)}/100). "
                    "Organic proof is already validated — boosting keeps social proof & lowers CPA."
                ),
                "recommended_budget": "Rs. 1,500 – 2,500 / day (3-day test)",
                "expected_impact": "2.5x – 4x ROAS with lower CPM than cold ads",
                "hook_preview": win.get("hook_preview", ""),
                "product_name": prod_label,
                "platform": win.get("platform", "instagram"),
                "permalink": win.get("permalink"),
                "status": "pending",
                "created_at": now_iso,
            })

        # B. Bleeding Ad -> Pause to Save Budget
        for camp in ad_campaigns:
            if camp.get("status_flag") == "bleeding":
                actions.append({
                    "id": str(uuid4()),
                    "action_type": "pause_bleeding_ad",
                    "stage": "ACT · Budget Guardrail",
                    "title": f"Pause Underperforming Ad: {camp['campaign_name']}",
                    "reason": f"Spent {camp['spend']} with 0 purchases and low CTR ({camp['ctr']}%). Pausing stops wasted spend.",
                    "recommended_budget": "Save 100% of remaining daily budget",
                    "expected_impact": "Protects net profit margin immediately",
                    "hook_preview": camp["campaign_name"],
                    "product_name": hero_product.get("name") if hero_product else "Catalog",
                    "platform": "facebook",
                    "status": "pending",
                    "created_at": now_iso,
                })
            elif camp.get("status_flag") == "winner":
                actions.append({
                    "id": str(uuid4()),
                    "action_type": "scale_winning_ad",
                    "stage": "ACT · Scale Winner",
                    "title": f"Scale Winning Campaign (+20%): {camp['campaign_name']}",
                    "reason": f"Strong CTR ({camp['ctr']}%) and {camp['purchases']} purchases in the last 7 days.",
                    "recommended_budget": "+20% daily budget increase",
                    "expected_impact": "Higher daily order volume without resetting learning phase",
                    "hook_preview": camp["campaign_name"],
                    "product_name": hero_product.get("name") if hero_product else "Catalog",
                    "platform": "facebook",
                    "status": "pending",
                    "created_at": now_iso,
                })

        # C. Always recommend next organic test video if no winners yet (so the loop is always actionable)
        if not winners:
            hero_name = hero_product.get("name") if hero_product else "your top margin product"
            short_hero = hero_name.split("-")[0].strip()[:45]
            actions.append({
                "id": str(uuid4()),
                "action_type": "shoot_next_hook",
                "stage": "ACT · Organic Test",
                "title": f"Post 2 Organic Test Videos for {short_hero}",
                "reason": (
                    "No organic video has crossed the 60/100 Virality Winner threshold yet. "
                    "Post 2 short Reels/TikToks first at Rs. 0 ad spend, then log or sync results so the agent picks the winner to boost."
                ),
                "recommended_budget": "Rs. 0 (Organic First)",
                "expected_impact": "Identifies winning creative before spending ad budget",
                "hook_preview": f"Test a 3-second relatable problem hook + live demo for {short_hero}",
                "product_name": hero_name,
                "platform": "instagram",
                "status": "pending",
                "created_at": now_iso,
            })

        state = {
            "workspace_id": ws_id,
            "last_cycle_at": now_iso,
            "loop_stage": "WAITING_APPROVAL",
            "meta_connection": {
                "connected": meta_assets.get("connected", False),
                "page_name": meta_assets.get("page_name"),
                "ig_username": meta_assets.get("ig_username"),
                "has_ig": bool(meta_assets.get("ig_user_id")),
                "has_fb_page": bool(meta_assets.get("page_id")),
                "has_ad_account": bool(meta_assets.get("ad_account_id")),
                "note": meta_assets.get("error"),
            },
            "observations": {
                "organic_videos_count": len(all_organic),
                "organic_winners_count": len(winners),
                "active_ad_campaigns_count": len(ad_campaigns),
                "learned_signals_count": learned.get("total_signals", 0),
                "top_organic_videos": all_organic[:8],
                "ad_campaigns": ad_campaigns[:6],
            },
            "actions": actions,
            "learning_summary": learned,
        }
        _AGENT_STATE[ws_id] = state
        return state

    @classmethod
    def get_state(cls, workspace_id: str) -> dict[str, Any]:
        ws_id = str(workspace_id)
        if ws_id not in _AGENT_STATE:
            return cls.run_cycle(ws_id)
        # Refresh learning summary on read
        _AGENT_STATE[ws_id]["learning_summary"] = LearningService.get_learned_insights(ws_id)
        return _AGENT_STATE[ws_id]

    @classmethod
    def decide_action(
        cls,
        workspace_id: str,
        action_id: str,
        decision: str,
    ) -> dict[str, Any]:
        ws_id = str(workspace_id)
        state = _AGENT_STATE.get(ws_id) or cls.run_cycle(ws_id)
        decision_clean = decision.lower().strip()
        target_action = None

        for act in state.get("actions", []):
            if act["id"] == action_id:
                act["status"] = "approved" if decision_clean == "approve" else "rejected"
                act["decided_at"] = datetime.now(timezone.utc).isoformat()
                target_action = act
                break

        if not target_action:
            return {"status": "not_found", "message": "Action not found."}

        # ── 4. LEARN (Feed decision back into LearningService) ───────────────
        LearningService.record_signal(
            workspace_id=ws_id,
            signal_type="winner" if decision_clean == "approve" else "poor",
            product_name=target_action.get("product_name"),
            channel=target_action.get("platform") or "instagram",
            funnel_stage="bofu" if target_action.get("action_type") == "boost_organic_winner" else "tofu",
            hook_text=target_action.get("hook_preview"),
            notes=f"Agent action {decision_clean}: {target_action.get('title')}",
        )

        # Generate ready-to-launch Paid Ad Wrapper & trigger Phase 3 Execution when approving
        boost_wrapper = None
        execution_result = None
        if decision_clean == "approve":
            from app.services.execution_service import ExecutionService
            if target_action.get("action_type") == "boost_organic_winner":
                short_prod = (target_action.get("product_name") or "this product").split("-")[0].strip()[:45]
                boost_wrapper = {
                    "ad_headline": f"{short_prod} — Open Parcel Check + Cash on Delivery!",
                    "primary_text": (
                        f"🔥 Thousands of viewers loved this video! Now get {short_prod} delivered anywhere in Pakistan.\n\n"
                        "✅ Rider ke samne parcel khol kar check karein\n"
                        "✅ 7-Day Easy Replacement Warranty\n"
                        "✅ Cash on Delivery Available\n\n"
                        "👇 Tap 'Shop Now' or Message on WhatsApp to confirm your order!"
                    ),
                    "recommended_budget": target_action.get("recommended_budget"),
                    "targeting_tip": "Use Existing Post (Spark Ad / Boost) to keep all organic views, likes, and comments attached.",
                }
                target_action["boost_wrapper"] = boost_wrapper
                execution_result = ExecutionService.boost_winner(
                    workspace_id=ws_id,
                    product_name=short_prod,
                    daily_budget_pkr=1500.0,
                    hook_preview=target_action.get("hook_preview") or "",
                    permalink=target_action.get("permalink"),
                )
                target_action["execution_result"] = execution_result
            elif target_action.get("action_type") == "pause_bleeding_ad":
                execution_result = ExecutionService.pause_campaign(
                    workspace_id=ws_id,
                    campaign_id=target_action.get("hook_preview") or "",
                    campaign_name=target_action.get("title") or "",
                )
                target_action["execution_result"] = execution_result

        state["learning_summary"] = LearningService.get_learned_insights(ws_id)
        return {
            "status": target_action["status"],
            "action": target_action,
            "boost_wrapper": boost_wrapper,
            "execution_result": execution_result,
            "learning_summary": state["learning_summary"],
        }
