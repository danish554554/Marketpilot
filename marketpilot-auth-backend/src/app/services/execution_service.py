from datetime import datetime, timezone
import logging
from typing import Any
from uuid import uuid4

import httpx

from app.config import get_settings
from app.services.learning_service import LearningService
from app.services.meta_graph_service import GRAPH_API_BASE, MetaGraphService
from app.supabase_client import get_service_client

logger = logging.getLogger("marketpilot.execution")

_EXECUTION_SETTINGS: dict[str, dict[str, Any]] = {}
_EXECUTION_HISTORY: dict[str, list[dict[str, Any]]] = {}


class ExecutionService:
    """
    Phase 3 Execution Engine (Auto-Publish + Auto-Boost with Strict Spend Guardrails):
    - Publishes approved posts/Reels to Facebook Page & Instagram Professional Account
    - Creates PAUSED Meta Ad campaigns / ad sets to boost organic winners within a strict daily cap
    - Pauses bleeding ad campaigns when approved
    - Supports Safe Dry-Run Mode by default until user enables Live Meta Execution
    """

    @classmethod
    def get_settings(cls, workspace_id: str) -> dict[str, Any]:
        ws_id = str(workspace_id)
        if ws_id not in _EXECUTION_SETTINGS:
            default_cap = get_settings().max_daily_boost_budget_pkr
            _EXECUTION_SETTINGS[ws_id] = {
                "dry_run_mode": True,
                "max_daily_budget_pkr": float(default_cap),
                "auto_publish_enabled": False,
                "auto_boost_enabled": False,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        return _EXECUTION_SETTINGS[ws_id]

    @classmethod
    def update_settings(cls, workspace_id: str, updates: dict[str, Any]) -> dict[str, Any]:
        cfg = cls.get_settings(workspace_id)
        for k in ("dry_run_mode", "max_daily_budget_pkr", "auto_publish_enabled", "auto_boost_enabled"):
            if k in updates and updates[k] is not None:
                cfg[k] = updates[k]
        cfg["updated_at"] = datetime.now(timezone.utc).isoformat()
        return cfg

    @classmethod
    def get_history(cls, workspace_id: str, limit: int = 20) -> list[dict[str, Any]]:
        return _EXECUTION_HISTORY.get(str(workspace_id), [])[:limit]

    @classmethod
    def _record_execution(cls, workspace_id: str, entry: dict[str, Any]) -> dict[str, Any]:
        ws_id = str(workspace_id)
        _EXECUTION_HISTORY.setdefault(ws_id, []).insert(0, entry)
        _EXECUTION_HISTORY[ws_id] = _EXECUTION_HISTORY[ws_id][:40]
        try:
            get_service_client().table("ai_generation_logs").insert({
                "id": entry["id"],
                "workspace_id": ws_id,
                "prompt_type": "agent_execution",
                "model_name": "marketpilot-executor-v1",
                "context_summary": entry,
                "guardrail_status": "pass" if entry.get("status") != "blocked_guardrail" else "fail",
            }).execute()
        except Exception:
            pass
        return entry

    @classmethod
    def publish_post(
        cls,
        workspace_id: str,
        platform: str,
        caption: str,
        media_url: str | None = None,
        is_video: bool = False,
        product_name: str | None = None,
    ) -> dict[str, Any]:
        cfg = cls.get_settings(workspace_id)
        dry_run = bool(cfg.get("dry_run_mode", True))
        plat = platform.lower().strip()
        token = MetaGraphService._get_token()
        assets = MetaGraphService.discover_assets(token) if token else {}

        status_str = "dry_run_ready"
        external_id = None
        detail = "Validated & queued in Safe Dry-Run Mode. Turn off Dry-Run Mode to publish live to Meta."

        if not dry_run:
            if not token:
                status_str = "missing_token"
                detail = "No Meta Access Token configured on server."
            elif plat == "facebook":
                page_id = assets.get("page_id")
                if not page_id:
                    status_str = "missing_page_id"
                    detail = "No linked Facebook Page found for this Meta token."
                else:
                    try:
                        with httpx.Client(timeout=15.0) as client:
                            if media_url and not is_video:
                                resp = client.post(
                                    f"{GRAPH_API_BASE}/{page_id}/photos",
                                    data={"url": media_url, "caption": caption, "access_token": token},
                                )
                            else:
                                resp = client.post(
                                    f"{GRAPH_API_BASE}/{page_id}/feed",
                                    data={"message": caption, "access_token": token},
                                )
                            if resp.status_code in (200, 201):
                                external_id = resp.json().get("id")
                                status_str = "published_live"
                                detail = f"Published live to Facebook Page ({page_id})."
                            else:
                                status_str = "meta_api_error"
                                detail = resp.text[:200]
                    except Exception as exc:
                        status_str = "meta_api_error"
                        detail = str(exc)
            elif plat == "instagram":
                ig_id = assets.get("ig_user_id")
                if not ig_id:
                    status_str = "missing_ig_account"
                    detail = "No linked Instagram Professional Account found."
                elif not media_url:
                    status_str = "media_url_required"
                    detail = "Instagram Graph API requires a public image_url or video_url (Reels) to publish."
                else:
                    try:
                        with httpx.Client(timeout=20.0) as client:
                            container_payload: dict[str, Any] = {"caption": caption, "access_token": token}
                            if is_video:
                                container_payload["media_type"] = "REELS"
                                container_payload["video_url"] = media_url
                            else:
                                container_payload["image_url"] = media_url
                            c_resp = client.post(f"{GRAPH_API_BASE}/{ig_id}/media", data=container_payload)
                            if c_resp.status_code in (200, 201):
                                creation_id = c_resp.json().get("id")
                                p_resp = client.post(
                                    f"{GRAPH_API_BASE}/{ig_id}/media_publish",
                                    data={"creation_id": creation_id, "access_token": token},
                                )
                                if p_resp.status_code in (200, 201):
                                    external_id = p_resp.json().get("id")
                                    status_str = "published_live"
                                    detail = f"Published live to Instagram (@{assets.get('ig_username') or ig_id})."
                                else:
                                    status_str = "meta_publish_error"
                                    detail = p_resp.text[:200]
                            else:
                                status_str = "meta_container_error"
                                detail = c_resp.text[:200]
                    except Exception as exc:
                        status_str = "meta_api_error"
                        detail = str(exc)

        entry = {
            "id": str(uuid4()),
            "action_type": "auto_publish",
            "platform": plat,
            "product_name": product_name or "Store Product",
            "caption_preview": caption[:140],
            "media_url": media_url,
            "status": status_str,
            "external_id": external_id,
            "detail": detail,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        return cls._record_execution(workspace_id, entry)

    @classmethod
    def boost_winner(
        cls,
        workspace_id: str,
        product_name: str,
        daily_budget_pkr: float,
        hook_preview: str = "",
        permalink: str | None = None,
    ) -> dict[str, Any]:
        cfg = cls.get_settings(workspace_id)
        max_cap = float(cfg.get("max_daily_budget_pkr") or 3000.0)
        dry_run = bool(cfg.get("dry_run_mode", True))

        # ── STRICT DAILY SPEND GUARDRAIL ─────────────────────────────────────
        if daily_budget_pkr <= 0 or daily_budget_pkr > max_cap:
            entry = {
                "id": str(uuid4()),
                "action_type": "boost_winner",
                "platform": "meta_ads",
                "product_name": product_name,
                "daily_budget_pkr": daily_budget_pkr,
                "status": "blocked_guardrail",
                "external_id": None,
                "detail": f"Blocked by Daily Spend Guardrail: requested Rs. {daily_budget_pkr:,.0f}/day exceeds cap of Rs. {max_cap:,.0f}/day.",
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            return cls._record_execution(workspace_id, entry)

        token = MetaGraphService._get_token()
        assets = MetaGraphService.discover_assets(token) if token else {}
        status_str = "dry_run_boost_ready"
        external_id = None
        detail = f"Boost plan validated within Rs. {max_cap:,.0f}/day guardrail (Safe Dry-Run Mode)."

        if not dry_run:
            ad_account_id = assets.get("ad_account_id")
            if not token or not ad_account_id:
                status_str = "missing_ad_account"
                detail = "Meta Access Token or Ad Account ID is missing for live Ads Manager execution."
            else:
                if not str(ad_account_id).startswith("act_"):
                    ad_account_id = f"act_{ad_account_id}"
                try:
                    with httpx.Client(timeout=15.0) as client:
                        # Create PAUSED campaign for safety so seller has final review in Ads Manager
                        resp = client.post(
                            f"{GRAPH_API_BASE}/{ad_account_id}/campaigns",
                            data={
                                "name": f"MarketPilot Boost - {product_name[:35]}",
                                "objective": "OUTCOME_TRAFFIC",
                                "status": "PAUSED",
                                "special_ad_categories": "[]",
                                "access_token": token,
                            },
                        )
                        if resp.status_code in (200, 201):
                            external_id = resp.json().get("id")
                            status_str = "created_paused_campaign"
                            detail = f"Created PAUSED Meta Boost Campaign ({external_id}) at Rs. {daily_budget_pkr:,.0f}/day."
                        else:
                            status_str = "meta_ads_error"
                            detail = resp.text[:200]
                except Exception as exc:
                    status_str = "meta_ads_error"
                    detail = str(exc)

        LearningService.record_signal(
            workspace_id=str(workspace_id),
            signal_type="winner",
            product_name=product_name,
            channel="paid",
            funnel_stage="bofu",
            hook_text=hook_preview,
            notes=f"Boost executed ({status_str}) at Rs. {daily_budget_pkr}/day",
        )

        entry = {
            "id": str(uuid4()),
            "action_type": "boost_winner",
            "platform": "meta_ads",
            "product_name": product_name,
            "daily_budget_pkr": daily_budget_pkr,
            "permalink": permalink,
            "status": status_str,
            "external_id": external_id,
            "detail": detail,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        return cls._record_execution(workspace_id, entry)

    @classmethod
    def pause_campaign(cls, workspace_id: str, campaign_id: str, campaign_name: str = "") -> dict[str, Any]:
        cfg = cls.get_settings(workspace_id)
        dry_run = bool(cfg.get("dry_run_mode", True))
        token = MetaGraphService._get_token()
        status_str = "dry_run_pause_ready"
        detail = f"Campaign '{campaign_name or campaign_id}' queued to pause (Safe Dry-Run Mode)."

        if not dry_run and token and campaign_id:
            try:
                with httpx.Client(timeout=12.0) as client:
                    resp = client.post(
                        f"{GRAPH_API_BASE}/{campaign_id}",
                        data={"status": "PAUSED", "access_token": token},
                    )
                    if resp.status_code in (200, 201):
                        status_str = "paused_live"
                        detail = f"Paused Meta Ad Campaign {campaign_id} live."
                    else:
                        status_str = "meta_ads_error"
                        detail = resp.text[:200]
            except Exception as exc:
                status_str = "meta_ads_error"
                detail = str(exc)

        entry = {
            "id": str(uuid4()),
            "action_type": "pause_campaign",
            "platform": "meta_ads",
            "product_name": campaign_name or campaign_id,
            "status": status_str,
            "external_id": campaign_id,
            "detail": detail,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        return cls._record_execution(workspace_id, entry)
