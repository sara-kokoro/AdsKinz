"""Lecture des pages publiques t.me (nom, photo, derniers posts). Aucun accès au compte."""

from __future__ import annotations

import html
import logging
import re

import httpx

logger = logging.getLogger(__name__)

# Seuls t.me / telegram.me sont appelés : pas d'adresse libre fournie par l'utilisateur.
_LINK = re.compile(r"^(?:https?://)?(?:www\.)?(?:t|telegram)\.me/(\+?[A-Za-z0-9_-]{3,64})(?:/[A-Za-z0-9_]{1,64})?/?(?:\?.*)?$")


async def _get(url: str) -> str:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(url)
        return response.text if response.status_code == 200 else ""
    except httpx.HTTPError as exc:
        logger.info("telegram_web.failed error=%s", exc)
        return ""


def _meta(page: str, prop: str) -> str | None:
    found = re.search(rf'<meta property="og:{prop}" content="([^"]*)"', page)
    return html.unescape(found.group(1)).strip() or None if found else None


async def link_preview(link: str) -> dict:
    match = _LINK.match(link.strip())
    if not match:
        return {"found": False}
    page = await _get(f"https://t.me/{match.group(1)}")
    # Sans titre propre à la page (lien inconnu), t.me affiche « Telegram: Contact ... ».
    title = _meta(page, "title")
    if not title or "tgme_page_title" not in page:
        return {"found": False}
    logo = _meta(page, "image")
    if logo and "telegram.org/img/t_logo" in logo:
        logo = None
    return {"found": True, "title": title, "logo": logo}


async def public_posts(username: str) -> list[str]:
    """Les 20 derniers textes d'un canal PUBLIC (aperçu t.me/s/...)."""
    name = username.lstrip("@")
    if not re.fullmatch(r"[A-Za-z0-9_]{3,64}", name):
        return []
    page = await _get(f"https://t.me/s/{name}")
    blocks = re.findall(r'<div class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>', page, re.S)
    texts = [html.unescape(re.sub(r"<[^>]+>", " ", block)).strip() for block in blocks]
    return [t[:300] for t in texts if t][-20:]
