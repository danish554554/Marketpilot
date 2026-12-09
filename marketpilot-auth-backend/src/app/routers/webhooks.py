from fastapi import APIRouter, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field

from app.config import get_settings
from app.dependencies import CurrentUser
from app.services.sales_bot_service import SalesBotService
from app.supabase_client import get_service_client

router = APIRouter(tags=["Meta Webhooks & Sales Bot"])


class SalesBotSettingsRequest(BaseModel):
    auto_reply_enabled: bool | None = None
    comment_to_dm_enabled: bool | None = None
    spam_auto_hide: bool | None = None
    order_link: str | None = None
    whatsapp_number: str | None = None
    trigger_keywords: list[str] | None = None


class SimulateInteractionRequest(BaseModel):
    platform: str = Field(default="instagram", description="instagram | facebook")
    event_type: str = Field(default="comment", description="comment | dm")
    text: str = Field(..., min_length=1)
    sender_name: str = Field(default="Ayesha Khan")
    post_caption: str = Field(default="")


def _get_workspace_id(user_id: str) -> str:
    res = (
        get_service_client()
        .table("business_workspaces")
        .select("id")
        .eq("owner_id", user_id)
        .maybe_single()
        .execute()
    )
    if res and res.data and res.data.get("id"):
        return str(res.data["id"])
    return user_id


# ── Official Meta Webhook Endpoints ──────────────────────────────────────────

@router.get("/webhooks/meta")
def verify_meta_webhook(
    hub_mode: str | None = Query(default=None, alias="hub.mode"),
    hub_verify_token: str | None = Query(default=None, alias="hub.verify_token"),
    hub_challenge: str | None = Query(default=None, alias="hub.challenge"),
):
    """Meta App Dashboard Webhook verification handshake."""
    expected_token = get_settings().meta_webhook_verify_token
    if hub_mode == "subscribe" and hub_verify_token == expected_token and hub_challenge is not None:
        return Response(content=str(hub_challenge), media_type="text/plain")
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Webhook verify token mismatch.")


@router.post("/webhooks/meta")
async def receive_meta_webhook(request: Request):
    """Receives live Instagram & Facebook comment/DM events from Meta Webhooks."""
    raw_body = await request.body()
    sig = request.headers.get("X-Hub-Signature-256")
    if not SalesBotService.verify_meta_signature(raw_body, sig):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid Meta webhook signature.")

    try:
        payload = await request.json()
    except Exception:
        return {"status": "ignored"}

    handled = SalesBotService.handle_webhook_payload(payload)
    return {"status": "ok", "handled_count": len(handled)}


# ── Authenticated Sales Bot Management Endpoints ──────────────────────────────

@router.get("/sales-bot/state")
def get_sales_bot_state(current_user: CurrentUser, request: Request):
    ws_id = _get_workspace_id(str(current_user.id))
    settings = get_settings()
    base_url = str(request.base_url).rstrip("/")
    return {
        "settings": SalesBotService.get_settings_for_workspace(ws_id),
        "events": SalesBotService.get_events(ws_id),
        "webhook_info": {
            "callback_url": f"{base_url}{settings.api_v1_prefix}/webhooks/meta",
            "verify_token": settings.meta_webhook_verify_token,
            "subscribed_fields": ["comments", "messages"],
        },
    }


@router.post("/sales-bot/settings")
def update_sales_bot_settings(payload: SalesBotSettingsRequest, current_user: CurrentUser):
    ws_id = _get_workspace_id(str(current_user.id))
    updated = SalesBotService.update_settings_for_workspace(ws_id, payload.model_dump())
    return {"status": "updated", "settings": updated}


@router.post("/sales-bot/simulate")
def simulate_sales_bot(payload: SimulateInteractionRequest, current_user: CurrentUser):
    ws_id = _get_workspace_id(str(current_user.id))
    event = SalesBotService.process_interaction(
        workspace_id=ws_id,
        platform=payload.platform.lower().strip(),
        event_type=payload.event_type.lower().strip(),
        text=payload.text.strip(),
        sender_name=payload.sender_name.strip() or "Customer",
        post_caption=payload.post_caption.strip(),
        is_simulation=True,
    )
    return {
        "event": event,
        "events": SalesBotService.get_events(ws_id),
    }
