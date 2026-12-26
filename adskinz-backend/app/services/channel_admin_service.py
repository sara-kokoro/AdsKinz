"""Vérification que le compte Telegram déclaré par l'éditeur est bien administrateur du canal.

L'éditeur peut renseigner son @username à l'avance (champ ``admin_username``). Dès que le bot
est ajouté au canal et peut lire la liste des administrateurs, on vérifie ce compte : s'il n'en
fait pas partie, la chaîne est suspendue avec un motif lisible.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime

from app.bot.aiogram_bot import get_admin_usernames
from app.core.enums import ChannelStatus
from app.models.placements import Channel

logger = logging.getLogger(__name__)

# États dans lesquels une chaîne est (ou va être) diffusée : seuls ceux-là sont suspendus.
SUSPENDABLE = {
    ChannelStatus.ACTIVE.value,
    ChannelStatus.ACTIVE_BUILDING_TRUST.value,
    ChannelStatus.APPROVED_NOT_STARTED.value,
}


def reason_text(handle: str) -> str:
    return (
        f"The Telegram account {handle} is not an administrator of this channel. "
        "Add it as an administrator, or correct the username in the channel settings."
    )


async def admin_username_status(channel: Channel) -> tuple[bool | None, str | None]:
    """``True`` : le pseudo est admin. ``False`` : il ne l'est pas.
    ``None`` : rien à vérifier (aucun pseudo) ou Telegram n'a pas pu répondre."""
    handle = (channel.admin_username or "").strip()
    if not handle:
        return None, None
    target = channel.telegram_chat_id or channel.public_link
    names, error = await get_admin_usernames(target)
    if names is None:
        return None, error
    return handle.lstrip("@").lower() in names, None


def suspend_for_missing_admin(channel: Channel) -> str:
    """Marque la chaîne comme suspendue (sans commit : l'appelant valide) et renvoie le motif."""
    reason = reason_text(channel.admin_username)
    channel.status = ChannelStatus.SUSPENDED.value
    channel.rejection_reason = reason
    channel.suspended_at = datetime.now(UTC)
    logger.warning("channels.suspended_admin_username channel=%s handle=%s", channel.id, channel.admin_username)
    return reason


async def enforce(channel: Channel) -> str | None:
    """Vérifie et suspend si besoin. Renvoie le motif si la chaîne vient d'être suspendue."""
    if channel.status not in SUSPENDABLE:
        return None
    ok, _ = await admin_username_status(channel)
    if ok is False:
        return suspend_for_missing_admin(channel)
    return None
