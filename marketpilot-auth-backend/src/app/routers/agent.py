from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.dependencies import CurrentUser
from app.services.agent_loop_service import AgentLoopService
from app.services.execution_service import ExecutionService
from app.supabase_client import get_service_client

router = APIRouter(prefix="/agent", tags=["Autonomous Agent Loop"])


class RunCycleRequest(BaseModel):
    access_token: str | None = None


class LogOrganicVideoRequest(BaseModel):
    product_name: str = Field(..., min_length=2)
    platform: str = Field(default="instagram")
    hook_preview: str = Field(..., min_length=3)
    views: int = Field(default=0, ge=0)
    likes: int = Field(default=0, ge=0)
    comments: int = Field(default=0, ge=0)
    shares: int = Field(default=0, ge=0)
    saved: int = Field(default=0, ge=0)
    permalink: str | None = None


class ActionDecisionRequest(BaseModel):
    decision: str = Field(..., description="approve | reject")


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


@router.get("/state")
def get_agent_state(current_user: CurrentUser):
    ws_id = _get_workspace_id(str(current_user.id))
    return AgentLoopService.get_state(ws_id)


@router.post("/run-cycle")
def run_agent_cycle(payload: RunCycleRequest, current_user: CurrentUser):
    ws_id = _get_workspace_id(str(current_user.id))
    return AgentLoopService.run_cycle(ws_id, access_token=payload.access_token)


@router.post("/log-organic")
def log_organic_video(payload: LogOrganicVideoRequest, current_user: CurrentUser):
    ws_id = _get_workspace_id(str(current_user.id))
    video = AgentLoopService.log_organic_video(
        workspace_id=ws_id,
        product_name=payload.product_name,
        platform=payload.platform,
        hook_preview=payload.hook_preview,
        views=payload.views,
        likes=payload.likes,
        comments=payload.comments,
        shares=payload.shares,
        saved=payload.saved,
        permalink=payload.permalink,
    )
    updated_state = AgentLoopService.run_cycle(ws_id)
    return {"video": video, "agent_state": updated_state}


@router.post("/actions/{action_id}/decide")
def decide_agent_action(action_id: str, payload: ActionDecisionRequest, current_user: CurrentUser):
    if payload.decision.lower().strip() not in ("approve", "reject"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Decision must be 'approve' or 'reject'.",
        )
    ws_id = _get_workspace_id(str(current_user.id))
    return AgentLoopService.decide_action(ws_id, action_id, payload.decision)


class ExecutionSettingsRequest(BaseModel):
    dry_run_mode: bool | None = None
    max_daily_budget_pkr: float | None = Field(default=None, ge=100, le=100000)
    auto_publish_enabled: bool | None = None
    auto_boost_enabled: bool | None = None


class ExecutePublishRequest(BaseModel):
    platform: str = Field(default="facebook", description="facebook | instagram")
    caption: str = Field(..., min_length=3)
    media_url: str | None = None
    is_video: bool = False
    product_name: str | None = None


class ExecuteBoostRequest(BaseModel):
    product_name: str = Field(..., min_length=2)
    daily_budget_pkr: float = Field(default=1500.0, gt=0)
    hook_preview: str = ""
    permalink: str | None = None


@router.get("/execution/state")
def get_execution_state(current_user: CurrentUser):
    ws_id = _get_workspace_id(str(current_user.id))
    return {
        "settings": ExecutionService.get_settings(ws_id),
        "history": ExecutionService.get_history(ws_id),
    }


@router.post("/execution/settings")
def update_execution_settings(payload: ExecutionSettingsRequest, current_user: CurrentUser):
    ws_id = _get_workspace_id(str(current_user.id))
    updated = ExecutionService.update_settings(ws_id, payload.model_dump())
    return {"status": "updated", "settings": updated}


@router.post("/execute/publish")
def execute_publish(payload: ExecutePublishRequest, current_user: CurrentUser):
    ws_id = _get_workspace_id(str(current_user.id))
    entry = ExecutionService.publish_post(
        workspace_id=ws_id,
        platform=payload.platform,
        caption=payload.caption,
        media_url=payload.media_url,
        is_video=payload.is_video,
        product_name=payload.product_name,
    )
    return {"execution": entry, "history": ExecutionService.get_history(ws_id)}


@router.post("/execute/boost")
def execute_boost(payload: ExecuteBoostRequest, current_user: CurrentUser):
    ws_id = _get_workspace_id(str(current_user.id))
    entry = ExecutionService.boost_winner(
        workspace_id=ws_id,
        product_name=payload.product_name,
        daily_budget_pkr=payload.daily_budget_pkr,
        hook_preview=payload.hook_preview,
        permalink=payload.permalink,
    )
    return {"execution": entry, "history": ExecutionService.get_history(ws_id)}
