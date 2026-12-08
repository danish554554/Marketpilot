from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.dependencies import CurrentUser
from app.services.agent_loop_service import AgentLoopService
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
