from datetime import datetime, timezone
import logging
from typing import Any
from uuid import uuid4

from app.supabase_client import get_service_client

logger = logging.getLogger("marketpilot.learning")

# Fast in-memory learning cache keyed by workspace_id
_LEARNING_MEMORY: dict[str, list[dict[str, Any]]] = {}


class LearningService:
    """
    Closed-Loop E-Commerce Learning & Preference Memory Engine.
    Captures seller feedback (copied, scheduled, regenerated, winner, poor) and
    real campaign metrics (ROAS, CTR, orders, COD RTO%) to continuously tune
    future hooks, offers, and channel recommendations per workspace.
    """

    @classmethod
    def record_signal(
        cls,
        workspace_id: str,
        signal_type: str,
        product_name: str | None = None,
        channel: str | None = None,
        funnel_stage: str | None = None,
        hook_text: str | None = None,
        offer_text: str | None = None,
        roas: float | None = None,
        ctr: float | None = None,
        orders_count: int | None = None,
        rto_rate: float | None = None,
        notes: str | None = None,
    ) -> dict[str, Any]:
        entry = {
            "id": str(uuid4()),
            "workspace_id": str(workspace_id),
            "signal_type": signal_type.lower().strip(),
            "product_name": (product_name or "").strip(),
            "channel": (channel or "tiktok").strip().lower(),
            "funnel_stage": (funnel_stage or "mofu").strip().upper(),
            "hook_text": (hook_text or "")[:240].strip(),
            "offer_text": (offer_text or "")[:120].strip(),
            "roas": roas,
            "ctr": ctr,
            "orders_count": orders_count,
            "rto_rate": rto_rate,
            "notes": (notes or "")[:300].strip(),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        _LEARNING_MEMORY.setdefault(str(workspace_id), []).insert(0, entry)
        _LEARNING_MEMORY[str(workspace_id)] = _LEARNING_MEMORY[str(workspace_id)][:100]

        # Persist into Supabase ai_generation_logs so learning survives server restarts
        try:
            client = get_service_client()
            client.table("ai_generation_logs").insert({
                "id": entry["id"],
                "workspace_id": str(workspace_id),
                "prompt_type": "ecommerce_learning_signal",
                "model_name": "marketpilot-closed-loop-v1",
                "context_summary": entry,
                "guardrail_status": "pass",
            }).execute()
        except Exception as exc:
            logger.debug(f"Learning signal DB persist skipped: {exc}")

        return entry

    @classmethod
    def _load_signals(cls, workspace_id: str, limit: int = 50) -> list[dict[str, Any]]:
        ws_id = str(workspace_id)
        if ws_id in _LEARNING_MEMORY and _LEARNING_MEMORY[ws_id]:
            return _LEARNING_MEMORY[ws_id][:limit]

        try:
            client = get_service_client()
            res = (
                client.table("ai_generation_logs")
                .select("context_summary,created_at")
                .eq("workspace_id", ws_id)
                .eq("prompt_type", "ecommerce_learning_signal")
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )
            signals = [
                row["context_summary"]
                for row in (res.data or [])
                if isinstance(row.get("context_summary"), dict)
            ]
            if signals:
                _LEARNING_MEMORY[ws_id] = signals
            return signals
        except Exception:
            return _LEARNING_MEMORY.get(ws_id, [])[:limit]

    @classmethod
    def get_learned_insights(cls, workspace_id: str) -> dict[str, Any]:
        signals = cls._load_signals(workspace_id)
        winning_hooks: list[str] = []
        avoided_hooks: list[str] = []
        channel_scores: dict[str, int] = {}
        winning_offers: list[str] = []

        for s in signals:
            stype = s.get("signal_type", "")
            ch = s.get("channel") or "tiktok"
            hook = s.get("hook_text") or ""
            offer = s.get("offer_text") or ""
            roas = s.get("roas") or 0
            rto = s.get("rto_rate") or 0

            weight = 0
            if stype == "winner" or (roas and roas >= 2.5):
                weight = 5
            elif stype in ("copied", "scheduled", "approved"):
                weight = 2
            elif stype in ("regenerated", "poor") or (rto and rto >= 30):
                weight = -2

            channel_scores[ch] = channel_scores.get(ch, 0) + weight

            if weight > 0 and hook and hook not in winning_hooks:
                winning_hooks.append(hook)
            elif weight < 0 and hook and hook not in avoided_hooks:
                avoided_hooks.append(hook)

            if weight > 0 and offer and offer not in winning_offers:
                winning_offers.append(offer)

        top_channels = sorted(channel_scores.items(), key=lambda x: x[1], reverse=True)
        return {
            "total_signals": len(signals),
            "winning_hooks": winning_hooks[:5],
            "avoided_hooks": avoided_hooks[:5],
            "top_channels": [ch for ch, score in top_channels if score > 0][:3],
            "winning_offers": winning_offers[:3],
            "recent_signals": signals[:10],
        }

    @classmethod
    def get_learned_prompt_context(cls, workspace_id: str | None) -> str:
        if not workspace_id:
            return ""
        insights = cls.get_learned_insights(workspace_id)
        if insights["total_signals"] == 0:
            return ""

        parts = [f"STORE CLOSED-LOOP LEARNING MEMORY ({insights['total_signals']} recorded signals):"]
        if insights["top_channels"]:
            parts.append(f"- Highest-performing channels for this store: {', '.join(insights['top_channels'])}.")
        if insights["winning_hooks"]:
            parts.append(f"- Winning hooks that converted/were approved: {' | '.join(insights['winning_hooks'][:3])}.")
        if insights["winning_offers"]:
            parts.append(f"- Top converting offers: {', '.join(insights['winning_offers'])}.")
        if insights["avoided_hooks"]:
            parts.append(f"- Avoid repeating rejected/low-intent hooks like: {' | '.join(insights['avoided_hooks'][:2])}.")
        return "\n".join(parts)
