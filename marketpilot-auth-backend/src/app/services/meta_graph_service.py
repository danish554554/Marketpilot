import logging
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger("marketpilot.meta_graph")

GRAPH_API_BASE = "https://graph.facebook.com/v19.0"


class MetaGraphService:
    """
    Phase 1 OBSERVE Connector for Meta APIs:
    - Auto-discovers linked Facebook Page, Instagram Professional Account, and Ad Account
    - Pulls live Instagram Reels/Posts with views/plays, reach, likes, comments, saves, and shares
    - Pulls live Facebook Page posts and engagement
    - Pulls live Meta Ads Manager campaign spend, clicks, CTR, and purchases
    """

    @classmethod
    def _get_token(cls, override_token: str | None = None) -> str | None:
        if override_token and override_token.strip():
            return override_token.strip()
        settings = get_settings()
        tok = settings.meta_access_token or settings.meta_ad_library_token
        return tok.strip() if tok and tok.strip() else None

    @classmethod
    def discover_assets(cls, access_token: str | None = None) -> dict[str, Any]:
        """
        Discovers connected Facebook Page ID, Instagram Business Account ID, and Ad Account ID.
        Uses explicit env vars first, then auto-discovers via /me/accounts and /me/adaccounts.
        """
        settings = get_settings()
        token = cls._get_token(access_token)
        result: dict[str, Any] = {
            "connected": bool(token),
            "page_id": settings.meta_page_id,
            "page_name": None,
            "ig_user_id": settings.meta_ig_user_id,
            "ig_username": None,
            "ad_account_id": settings.meta_ad_account_id,
            "error": None,
        }
        if not token:
            result["error"] = "No Meta Access Token configured."
            return result

        try:
            with httpx.Client(timeout=12.0) as client:
                if not result["page_id"] or not result["ig_user_id"]:
                    resp = client.get(
                        f"{GRAPH_API_BASE}/me/accounts",
                        params={
                            "fields": "id,name,instagram_business_account{id,username}",
                            "access_token": token,
                        },
                    )
                    if resp.status_code == 200:
                        pages = resp.json().get("data") or []
                        for p in pages:
                            if not result["page_id"]:
                                result["page_id"] = p.get("id")
                                result["page_name"] = p.get("name")
                            ig = p.get("instagram_business_account")
                            if ig and ig.get("id") and not result["ig_user_id"]:
                                result["ig_user_id"] = ig.get("id")
                                result["ig_username"] = ig.get("username")
                                result["page_id"] = p.get("id")
                                result["page_name"] = p.get("name")
                                break
                    else:
                        err_msg = resp.json().get("error", {}).get("message") if resp.headers.get("content-type", "").startswith("application/json") else resp.text[:160]
                        result["error"] = f"Meta Pages lookup: {err_msg}"

                if not result["ad_account_id"]:
                    ad_resp = client.get(
                        f"{GRAPH_API_BASE}/me/adaccounts",
                        params={"fields": "id,name,account_status", "limit": 3, "access_token": token},
                    )
                    if ad_resp.status_code == 200:
                        ad_accounts = ad_resp.json().get("data") or []
                        if ad_accounts:
                            result["ad_account_id"] = ad_accounts[0].get("id")
        except Exception as exc:
            logger.warning(f"Meta asset discovery failed: {exc}")
            result["error"] = str(exc)

        return result

    @classmethod
    def fetch_instagram_media_with_insights(
        cls,
        ig_user_id: str | None = None,
        access_token: str | None = None,
        limit: int = 12,
    ) -> list[dict[str, Any]]:
        """
        Fetches recent Instagram Reels & Posts along with plays/views, reach, likes, comments, saves, and shares.
        Computes an Organic Virality Score to identify 'Ready to Boost' winners.
        """
        token = cls._get_token(access_token)
        if not token:
            return []

        target_ig = ig_user_id
        if not target_ig:
            assets = cls.discover_assets(token)
            target_ig = assets.get("ig_user_id")
        if not target_ig:
            return []

        items: list[dict[str, Any]] = []
        try:
            with httpx.Client(timeout=15.0) as client:
                media_resp = client.get(
                    f"{GRAPH_API_BASE}/{target_ig}/media",
                    params={
                        "fields": "id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,thumbnail_url",
                        "limit": limit,
                        "access_token": token,
                    },
                )
                if media_resp.status_code != 200:
                    logger.warning(f"IG media fetch returned {media_resp.status_code}: {media_resp.text[:200]}")
                    return []

                for m in (media_resp.json().get("data") or []):
                    media_id = m.get("id")
                    likes = int(m.get("like_count") or 0)
                    comments = int(m.get("comments_count") or 0)
                    views = 0
                    reach = 0
                    saved = 0
                    shares = 0

                    # Fetch insights for each post/reel
                    try:
                        m_type = (m.get("media_product_type") or m.get("media_type") or "").upper()
                        metrics = "plays,reach,saved,shares" if "REEL" in m_type or "VIDEO" in m_type else "reach,saved"
                        ins_resp = client.get(
                            f"{GRAPH_API_BASE}/{media_id}/insights",
                            params={"metric": metrics, "access_token": token},
                        )
                        if ins_resp.status_code == 200:
                            for entry in (ins_resp.json().get("data") or []):
                                name = entry.get("name")
                                vals = entry.get("values") or []
                                val = int(vals[0].get("value") or 0) if vals else 0
                                if name in ("plays", "views", "video_views"):
                                    views = val
                                elif name == "reach":
                                    reach = val
                                elif name == "saved":
                                    saved = val
                                elif name == "shares":
                                    shares = val
                    except Exception:
                        pass

                    # Compute Organic Virality Score (weighted heavily toward saves, shares, comments, and views)
                    effective_views = views or reach
                    engagement = likes + (comments * 3) + (saved * 4) + (shares * 5)
                    eng_rate = round((engagement / max(effective_views, 1)) * 100, 2) if effective_views > 0 else 0.0
                    virality_score = min(
                        100,
                        int(
                            min(40, (effective_views / 250))
                            + min(30, eng_rate * 3)
                            + min(30, (comments * 2) + (shares * 3) + (saved * 2))
                        ),
                    )

                    caption = (m.get("caption") or "").strip()
                    items.append({
                        "id": media_id,
                        "platform": "instagram",
                        "media_type": m.get("media_product_type") or m.get("media_type") or "REEL",
                        "caption": caption[:240],
                        "hook_preview": caption.split("\n")[0][:110] if caption else "Untitled Instagram Reel",
                        "permalink": m.get("permalink"),
                        "timestamp": m.get("timestamp"),
                        "views": effective_views,
                        "reach": reach,
                        "likes": likes,
                        "comments": comments,
                        "saved": saved,
                        "shares": shares,
                        "engagement_rate": eng_rate,
                        "virality_score": virality_score,
                        "ready_to_boost": virality_score >= 60 or effective_views >= 3000 or comments >= 10,
                    })
        except Exception as exc:
            logger.warning(f"Instagram media insights error: {exc}")

        items.sort(key=lambda x: x["virality_score"], reverse=True)
        return items

    @classmethod
    def fetch_facebook_page_posts(
        cls,
        page_id: str | None = None,
        access_token: str | None = None,
        limit: int = 8,
    ) -> list[dict[str, Any]]:
        """Fetches recent Facebook Page posts with reactions, comments, and shares."""
        token = cls._get_token(access_token)
        if not token:
            return []

        target_page = page_id
        if not target_page:
            assets = cls.discover_assets(token)
            target_page = assets.get("page_id")
        if not target_page:
            return []

        posts: list[dict[str, Any]] = []
        try:
            with httpx.Client(timeout=12.0) as client:
                resp = client.get(
                    f"{GRAPH_API_BASE}/{target_page}/posts",
                    params={
                        "fields": "id,message,created_time,permalink_url,shares,comments.summary(true),reactions.summary(true)",
                        "limit": limit,
                        "access_token": token,
                    },
                )
                if resp.status_code != 200:
                    return []
                for p in (resp.json().get("data") or []):
                    msg = (p.get("message") or "").strip()
                    reactions = int((p.get("reactions") or {}).get("summary", {}).get("total_count") or 0)
                    comments = int((p.get("comments") or {}).get("summary", {}).get("total_count") or 0)
                    shares = int((p.get("shares") or {}).get("count") or 0)
                    score = min(100, (reactions * 2) + (comments * 5) + (shares * 6))
                    posts.append({
                        "id": p.get("id"),
                        "platform": "facebook",
                        "hook_preview": msg.split("\n")[0][:110] if msg else "Facebook Page Post",
                        "permalink": p.get("permalink_url"),
                        "timestamp": p.get("created_time"),
                        "likes": reactions,
                        "comments": comments,
                        "shares": shares,
                        "virality_score": score,
                        "ready_to_boost": score >= 50 or comments >= 8,
                    })
        except Exception as exc:
            logger.warning(f"Facebook page posts fetch error: {exc}")

        posts.sort(key=lambda x: x["virality_score"], reverse=True)
        return posts

    @classmethod
    def fetch_ad_account_insights(
        cls,
        ad_account_id: str | None = None,
        access_token: str | None = None,
        limit: int = 8,
    ) -> list[dict[str, Any]]:
        """Fetches active Meta Ads Manager campaign spend, impressions, clicks, CTR, and CPC (last 7 days)."""
        token = cls._get_token(access_token)
        if not token:
            return []

        target_act = ad_account_id
        if not target_act:
            assets = cls.discover_assets(token)
            target_act = assets.get("ad_account_id")
        if not target_act:
            return []
        if not str(target_act).startswith("act_"):
            target_act = f"act_{target_act}"

        campaigns: list[dict[str, Any]] = []
        try:
            with httpx.Client(timeout=12.0) as client:
                resp = client.get(
                    f"{GRAPH_API_BASE}/{target_act}/insights",
                    params={
                        "level": "campaign",
                        "date_preset": "last_7d",
                        "fields": "campaign_id,campaign_name,spend,impressions,clicks,ctr,cpc,actions",
                        "limit": limit,
                        "access_token": token,
                    },
                )
                if resp.status_code != 200:
                    return []
                for row in (resp.json().get("data") or []):
                    spend = float(row.get("spend") or 0)
                    clicks = int(row.get("clicks") or 0)
                    ctr = float(row.get("ctr") or 0)
                    purchases = 0
                    for act in (row.get("actions") or []):
                        if act.get("action_type") in ("purchase", "omni_purchase", "offsite_conversion.fb_pixel_purchase"):
                            purchases += int(float(act.get("value") or 0))
                    campaigns.append({
                        "campaign_id": row.get("campaign_id"),
                        "campaign_name": row.get("campaign_name") or "Ad Campaign",
                        "spend": round(spend, 2),
                        "impressions": int(row.get("impressions") or 0),
                        "clicks": clicks,
                        "ctr": round(ctr, 2),
                        "purchases": purchases,
                        "status_flag": "winner" if purchases >= 3 or ctr >= 2.0 else ("bleeding" if spend >= 15 and purchases == 0 and ctr < 0.8 else "testing"),
                    })
        except Exception as exc:
            logger.warning(f"Meta ad account insights error: {exc}")

        return campaigns
