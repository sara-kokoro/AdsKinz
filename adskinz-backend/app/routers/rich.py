"""Éditeur riche : lire, enregistrer et recevoir en essai les blocs d'un créatif."""

from __future__ import annotations

import html
import re
import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.bot.rich import post_rich, send_rich, send_text
from app.config import settings
from app.core.deps import CurrentAdvertiserDep, RateLimiter, SessionDep
from app.core.errors import NotFoundError, ValidationError
from app.core.rich_blocks import BlockError, render_blocks
from app.models.accounts import UserAccount
from app.routers.advertiser import _owned_campaign, _owned_creative
from app.services import creative_service, upload_service

router = APIRouter(prefix="/advertiser/campaigns", tags=["rich editor"])
_PATH = "/{campaign_id}/creatives/{creative_id}/blocks"
_FOOTER = '<footer><a href="https://adskinz.me/">Sponsorisé via AdsKinz</a></footer>'


class BlocksPayload(BaseModel):
    blocks: list[dict] = Field(min_length=1, max_length=200)


def _render(blocks: list[dict]) -> str:
    try:
        return render_blocks(blocks)
    except BlockError as exc:
        raise ValidationError(str(exc)) from exc


def _plain(rich: str) -> str:
    """Texte seul (parties masquées et repliées comprises) pour le format normal."""
    text = re.sub(r"</(p|h\d|li|tr|summary|blockquote|aside|footer|figcaption)>|<br>", "\n", rich)
    text = html.unescape(re.sub(r"<[^>]*>", " ", text))
    lines = (" ".join(line.split()) for line in text.splitlines())
    return "\n".join(line for line in lines if line)


async def _check_with_telegram(advertiser, session, rich: str, origin: str) -> None:
    """Seul Telegram sait s'il accepte : on envoie un essai avant d'enregistrer."""
    account = await session.get(UserAccount, advertiser.account_id)
    chat_id = settings.RICH_CHECK_CHAT_ID or (account.telegram_id if account else None)
    if not chat_id:
        raise ValidationError("Relie ton compte Telegram pour vérifier ta publication.")
    message_id, error = await post_rich(chat_id, rich)
    if error:
        raise ValidationError(f"Telegram refuserait cette publication : {error}")
    if settings.RICH_CHECK_CHAT_ID:
        # La copie reste dans le canal privé : c'est la pub entière, pour la modération.
        await send_text(chat_id, f"Ci-dessus : {origin}")


@router.get(_PATH)
async def get_blocks(
    campaign_id: uuid.UUID, creative_id: uuid.UUID,
    advertiser: CurrentAdvertiserDep, session: SessionDep,
) -> dict:
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)
    creative = await _owned_creative(campaign, creative_id)
    return {"blocks": creative.blocks}


@router.put(_PATH)
async def save_blocks(
    campaign_id: uuid.UUID, creative_id: uuid.UUID, payload: BlocksPayload,
    advertiser: CurrentAdvertiserDep, session: SessionDep,
) -> dict:
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)
    creative = await _owned_creative(campaign, creative_id)
    rich = _render(payload.blocks)
    plain = _plain(rich)
    if not plain:
        raise ValidationError("La publication doit contenir du texte.")
    await _check_with_telegram(
        advertiser, session, rich + _FOOTER,
        f"campagne « {campaign.name} » ({campaign.id}), annonceur {advertiser.id}",
    )
    creative.ad_text = html.escape(plain[:900], quote=False)[:900]
    creative.blocks = payload.blocks  # après ad_text, qui efface les anciens blocs
    creative_service.sync_primary_creative(campaign)
    await session.commit()
    return {"blocks": payload.blocks}


@router.post(
    "/{campaign_id}/creatives/{creative_id}/preview",
    dependencies=[Depends(RateLimiter("rich_preview", 10, 600))],
)
async def preview(
    campaign_id: uuid.UUID, creative_id: uuid.UUID, payload: BlocksPayload,
    advertiser: CurrentAdvertiserDep, session: SessionDep,
) -> dict:
    campaign = await _owned_campaign(session, advertiser.id, campaign_id)
    await _owned_creative(campaign, creative_id)
    account = await session.get(UserAccount, advertiser.account_id)
    if account is None:
        raise NotFoundError("Compte introuvable.")
    if not account.telegram_id:
        raise ValidationError("Relie ton compte Telegram pour recevoir l'essai.")
    error = await send_rich(account.telegram_id, _render(payload.blocks) + _FOOTER)
    if error:
        raise ValidationError(f"Telegram a refusé la publication : {error}")
    return {"sent": True}


_MEDIA_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
                "image/gif": "gif", "video/mp4": "mp4"}
_MEDIA_MAX = 7 * 1024 * 1024


class MediaPayload(BaseModel):
    content_type: str = Field(alias="contentType")
    size: int = Field(gt=0)


@router.post("/media-url", dependencies=[Depends(RateLimiter("rich_media", 30, 600))])
async def media_url(payload: MediaPayload, advertiser: CurrentAdvertiserDep) -> dict[str, str]:
    """Envoi direct vers R2. La taille est signée : un fichier plus gros est refusé."""
    ext = _MEDIA_TYPES.get(payload.content_type)
    if ext is None:
        raise ValidationError("Formats acceptés : JPG, PNG, WEBP, GIF ou MP4.")
    if payload.size > _MEDIA_MAX:
        raise ValidationError("Le fichier doit faire moins de 7 Mo.")
    return upload_service.create_media_upload_url(
        advertiser_id=advertiser.id, content_type=payload.content_type, ext=ext, size=payload.size
    )
