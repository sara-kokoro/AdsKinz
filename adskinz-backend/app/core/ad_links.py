"""Remplace les liens du texte d'une pub par des liens de suivi."""

from __future__ import annotations

import html
import re
from collections.abc import Callable

_TAG_RE = re.compile(r"(<[^>]*>)")
_HREF_RE = re.compile(r"""(href\s*=\s*)(["'])(.*?)\2""", re.IGNORECASE)
_URL_RE = re.compile(r"""(?<![\w/@.])(?:https?://|t\.me/)[^\s<>"']+""", re.IGNORECASE)
_TRAILING = ".,;:!?)]}»…"


def _full(url: str) -> str:
    url = html.unescape(url)
    return url if url.lower().startswith("http") else f"https://{url}"


def rewrite_links(body: str, shorten: Callable[[str], str]) -> str:
    """``shorten`` reçoit l'adresse réelle et renvoie le lien de suivi.

    Le texte enregistré de l'annonceur n'est jamais modifié : seul le message
    envoyé l'est. Les blocs ``code``/``pre`` restent tels quels.
    """

    def bare(match: re.Match[str]) -> str:
        url = match.group(0).rstrip(_TRAILING)
        return html.escape(shorten(_full(url))) + match.group(0)[len(url):]

    out: list[str] = []
    literal = 0
    for index, part in enumerate(_TAG_RE.split(body)):
        if index % 2:
            name = part.strip("</>").split(" ")[0].lower()
            if name in ("code", "pre"):
                literal += -1 if part.startswith("</") else 1
            elif name == "a":
                part = _HREF_RE.sub(
                    lambda m: m.group(1) + m.group(2)
                    + html.escape(shorten(_full(m.group(3)))) + m.group(2),
                    part,
                )
        elif literal <= 0:
            part = _URL_RE.sub(bare, part)
        out.append(part)
    return "".join(out)
