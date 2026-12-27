"""Modèle de publication « Rich Message » (essai privé, sans effet sur la diffusion)."""

from __future__ import annotations

import html
import re

import httpx

from app.config import settings

_BULLET_RE = re.compile(r"^\s*(?:✅|☑️|📥|📱|•|-|▪️|✔️)\s*")
_TAGS_RE = re.compile(r"<[^>]+>")


def build_rich_html(ad_text: str, image_url: str | None, label: str, url: str) -> str:
    """Première ligne = titre, lignes à puce = liste, le reste = paragraphes.

    ``ad_text`` est le HTML déjà validé de l'éditeur.
    """
    lines = [line.strip() for line in ad_text.splitlines() if line.strip()]
    parts: list[str] = []
    if image_url:
        parts.append(f'<img src="{html.escape(image_url)}"/>')
    if lines:
        parts.append(f"<h3>{_TAGS_RE.sub('', lines[0])}</h3>")
    items: list[str] = []

    def flush() -> None:
        if items:
            parts.append("<ul>" + "".join(f"<li>{item}</li>" for item in items) + "</ul>")
            items.clear()

    for line in lines[1:]:
        if set(line) <= set("═─-_= "):
            continue
        if _BULLET_RE.match(line):
            items.append(_BULLET_RE.sub("", line))
        else:
            flush()
            parts.append(f"<p>{line}</p>")
    flush()
    parts.append(
        '<tg-button-row align="center">'
        f'<tg-button type="url" style="primary" url="{html.escape(url)}">'
        f"{html.escape(label)}</tg-button></tg-button-row>"
    )
    parts.append(
        '<hr/><footer><a href="https://adskinz.me/">Sponsorisé via AdsKinz</a></footer>'
    )
    return "".join(parts)


async def send_rich(chat_id: int, rich_html: str) -> str | None:
    """Renvoie ``None`` si le message est parti, sinon le motif du refus."""
    api = f"https://api.telegram.org/bot{settings.BOT_TOKEN}/sendRichMessage"
    payload = {"chat_id": chat_id, "rich_message": {"html": rich_html}}
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            data = (await client.post(api, json=payload)).json()
    except (httpx.HTTPError, ValueError) as exc:
        return type(exc).__name__  # jamais l'URL : elle contient le token
    return None if data.get("ok") else str(data.get("description"))
