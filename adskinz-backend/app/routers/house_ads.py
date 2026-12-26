"""Console admin : créer, démarrer et arrêter les pubs maison."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.core.deps import CurrentAdminDep, SessionDep
from app.core.errors import NotFoundError
from app.models.house_ads import HouseAd, HousePost

router = APIRouter(prefix="/admin/house-ads", tags=["admin"])


class HouseAdIn(BaseModel):
    title: str = Field(min_length=2, max_length=80)
    text_fr: str = Field(min_length=10, max_length=800)
    text_en: str = Field(min_length=10, max_length=800)
    image_url: str | None = Field(default=None, max_length=1024, pattern=r"^https://")


async def _get(session, ad_id: uuid.UUID) -> HouseAd:
    ad = await session.get(HouseAd, ad_id)
    if ad is None:
        raise NotFoundError("Pub introuvable.")
    return ad


@router.get("")
async def list_ads(admin: CurrentAdminDep, session: SessionDep) -> dict:
    rows = (await session.execute(
        select(HouseAd, func.count(HousePost.message_id))
        .outerjoin(HousePost, HousePost.house_ad_id == HouseAd.id)
        .group_by(HouseAd.id).order_by(HouseAd.created_at.desc())
    )).all()
    return {"items": [{"id": str(a.id), "title": a.title, "textFr": a.text_fr,
                       "status": a.status, "posts": n} for a, n in rows]}


@router.post("")
async def create_ad(body: HouseAdIn, admin: CurrentAdminDep, session: SessionDep) -> dict:
    ad = HouseAd(**body.model_dump(), status="draft")
    session.add(ad)
    await session.commit()
    return {"id": str(ad.id)}


@router.post("/{ad_id}/start")
async def start_ad(ad_id: uuid.UUID, admin: CurrentAdminDep, session: SessionDep) -> dict:
    ad = await _get(session, ad_id)
    if ad.status != "running":
        ad.status, ad.started_at = "running", datetime.now(UTC)
        await session.commit()
    return {"status": ad.status}


@router.post("/{ad_id}/stop")
async def stop_ad(ad_id: uuid.UUID, admin: CurrentAdminDep, session: SessionDep) -> dict:
    ad = await _get(session, ad_id)
    ad.status = "stopped"
    await session.commit()
    return {"status": ad.status}
