from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.dependencies import CurrentUser, get_current_user
from app.services.learning_service import LearningService
from app.supabase_client import get_service_client

router = APIRouter(prefix="/learning", tags=["E-Commerce Learning"])


class LearningSignalRequest(BaseModel):
    signal_type: str = Field(..., description="copied | scheduled | approved | regenerated | winner | poor")
    product_name: str | None = None
    channel: str | None = "tiktok"
    funnel_stage: str | None = "mofu"
    hook_text: str | None = None
    offer_text: str | None = None
    roas: float | None = None
    ctr: float | None = None
    orders_count: int | None = None
    rto_rate: float | None = None
    notes: str | None = None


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


@router.post("/feedback")
def record_learning_feedback(
    payload: LearningSignalRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    ws_id = _get_workspace_id(str(current_user.id))
    entry = LearningService.record_signal(
        workspace_id=ws_id,
        signal_type=payload.signal_type,
        product_name=payload.product_name,
        channel=payload.channel,
        funnel_stage=payload.funnel_stage,
        hook_text=payload.hook_text,
        offer_text=payload.offer_text,
        roas=payload.roas,
        ctr=payload.ctr,
        orders_count=payload.orders_count,
        rto_rate=payload.rto_rate,
        notes=payload.notes,
    )
    return {"status": "recorded", "signal": entry}


@router.get("/insights")
def get_learning_insights(current_user: CurrentUser = Depends(get_current_user)):
    ws_id = _get_workspace_id(str(current_user.id))
    return LearningService.get_learned_insights(ws_id)
