"""Lit le texte d'une page publique donnée par l'annonceur (protégé contre le SSRF)."""

from __future__ import annotations

import asyncio
import html
import ipaddress
import re
import socket
from urllib.parse import urljoin, urlsplit

import httpx

_LINK_RE = re.compile(r"(?:https?://[^\s<>\"']+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|me|online|net|org|io|app|fr|tg|xyz|site)\b(?:/[^\s<>\"']*)?)", re.I)


def find_link(text: str) -> str:
    match = _LINK_RE.search(text or "")
    if not match:
        return ""
    url = match.group(0).rstrip(".,;:!?)")
    return url if url.lower().startswith("http") else f"https://{url}"


async def _is_public(host: str) -> bool:
    try:
        infos = await asyncio.get_running_loop().getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except OSError:
        return False
    return bool(infos) and all(ipaddress.ip_address(i[4][0]).is_global for i in infos)


async def read_page(url: str) -> str:
    """Titre, description et début du texte ; chaîne vide si la page est illisible."""
    try:
        async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
            for _ in range(4):
                parts = urlsplit(url)
                if parts.scheme not in ("http", "https") or not parts.hostname or not await _is_public(parts.hostname):
                    return ""
                async with client.stream("GET", url, headers={"User-Agent": "AdsKinzBot/1.0"}) as response:
                    if response.is_redirect:
                        url = urljoin(url, response.headers.get("location", ""))
                        continue
                    if response.status_code != 200 or "html" not in response.headers.get("content-type", ""):
                        return ""
                    raw = b""
                    async for chunk in response.aiter_bytes():
                        raw += chunk
                        if len(raw) > 400_000:
                            break
                break
            else:
                return ""
    except (httpx.HTTPError, ValueError):
        return ""
    page = raw.decode("utf-8", "replace")
    head = re.findall(r"<title[^>]*>(.*?)</title>", page, re.I | re.S)[:1]
    head += re.findall(r"<meta[^>]+(?:description|og:title)[^>]+content=[\"']([^\"']+)", page, re.I)[:3]
    body = re.sub(r"(?is)<(script|style|noscript|svg)[^>]*>.*?</\1>|<[^>]+>", " ", page)
    return " ".join(html.unescape(" ".join([*head, body])).split())[:4000]
