"""Modèle de publication « Rich Message » (essai privé, sans effet sur la diffusion)."""

from __future__ import annotations

import html
import re

import httpx

from app.config import settings

_BULLET_RE = re.compile(r"^\s*(?:✅|☑️|📥|📱|•|-|▪️|✔️)\s*")
_TAGS_RE = re.compile(r"<[^>]+>")


_FOOTER = '<footer><a href="https://adskinz.me/">Sponsorisé via AdsKinz</a></footer>'
_AD_LIMIT = 160  # longueur d'une description Telegram Ads


def _lines(ad_text: str) -> list[str]:
    # L'éditeur peut avoir échappé deux fois « & » : on ramène à une seule fois.
    while "&amp;amp;" in ad_text:
        ad_text = ad_text.replace("&amp;amp;", "&amp;")
    lines = (line.strip() for line in ad_text.splitlines())
    return [line for line in lines if line and not set(line) <= set("═─-_= ")]


def _body(lines: list[str]) -> str:
    parts: list[str] = []
    items: list[str] = []
    for line in [*lines, None]:
        if line is not None and _BULLET_RE.match(line):
            items.append(_BULLET_RE.sub("", line))
            continue
        if items:
            parts.append("<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>")
            items = []
        if line is not None:
            parts.append(f"<p>{line}</p>")
    return "".join(parts)


def _button(label: str, url: str, style: str) -> str:
    return (
        f'<tg-button-row><tg-button type="url" style="{style}" url="{html.escape(url)}">'
        f"{html.escape(label)}</tg-button></tg-button-row>"
    )


def build_variants(
    name: str, ad_text: str, image_url: str | None, label: str, url: str
) -> list[str]:
    """Trois présentations de la même pub."""
    lines = _lines(ad_text)
    title = _TAGS_RE.sub("", lines[0]) if lines else html.escape(name)
    rest = lines[1:]
    image = f'<img src="{html.escape(image_url)}"/>' if image_url else ""
    if label.strip().lower() == "open":
        label = "VOIR LA CHAÎNE" if "t.me/" in url else "DÉCOUVRIR"

    # A : carte façon Telegram Ads. Coupée sur le texte sans balises.
    plain = " ".join(_TAGS_RE.sub("", _BULLET_RE.sub("", line)) for line in (rest or lines))
    if len(plain) > _AD_LIMIT:
        plain = html.escape(html.unescape(plain)[:_AD_LIMIT].rsplit(" ", 1)[0]) + "…"
    card = (
        f"<blockquote>{image}<p><b>Publicité</b></p><p><b>{html.escape(name)}</b></p>"
        f"<p>{plain}</p><hr/>{_button(label, url, 'link')}</blockquote>{_FOOTER}"
    )

    # Légende grise sous l'image : la première phrase qui n'est pas une puce.
    caption = next((l for l in rest if not _BULLET_RE.match(l)), "")
    if image and caption:
        image = f"<figure>{image}<figcaption><i>{caption}</i></figcaption></figure>"
        rest = [l for i, l in enumerate(rest) if i != rest.index(caption)]

    # B : titre au-dessus de l'image, puis le texte complet.
    headline = f"<h2>{title}</h2>{image}{_body(rest)}{_button(label, url, 'primary')}<hr/>{_FOOTER}"

    # C : avantages en tableau, le reste replié.
    perks = [_BULLET_RE.sub("", l) for l in rest if _BULLET_RE.match(l)]
    others = [l for l in rest if not _BULLET_RE.match(l)]
    table = (
        "<table bordered striped>"
        + "".join(f"<tr><td>{perk}</td></tr>" for perk in perks)
        + "</table>"
        if perks
        else ""
    )
    details = f"<details><summary>En savoir plus</summary>{_body(others)}</details>" if others else ""
    compact = f"{image}<h3>{title}</h3>{table}{details}{_button(label, url, 'success')}{_FOOTER}"
    return [card, headline, compact]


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
