"""Blocs de l'éditeur -> HTML « Rich Message ». Tout est validé ici, côté serveur."""

from __future__ import annotations

import html
import math
import re
from collections.abc import Callable
from html.parser import HTMLParser

MAX_TEXT, MAX_BLOCKS, MAX_MEDIA, MAX_COLUMNS, MAX_DEPTH = 4500, 500, 50, 20, 8
_INLINE = {"b", "i", "u", "s", "code", "mark", "sub", "sup", "tg-spoiler", "tg-math",
           "a", "tg-time", "tg-reference", "tg-emoji"}
_ATTRS = {"a": ("href",), "tg-time": ("unix", "format"), "tg-reference": ("name",),
          "tg-emoji": ("emoji-id",)}
_STYLES = {"blue": "primary", "green": "success", "red": "danger"}
_MEDIA = {"image": "img", "video": "video", "audio": "audio", "document": "tg-document"}


class BlockError(ValueError):
    """Message destiné à l'annonceur."""


def _web(url: object) -> str:
    value = str(url or "").strip()
    if not re.match(r"https?://[^\s<>\"']+$", value, re.IGNORECASE):
        raise BlockError("Adresse invalide : elle doit commencer par http:// ou https://.")
    return value


class _Inline(HTMLParser):
    def __init__(self, link: Callable[[str], str]) -> None:
        super().__init__(convert_charrefs=True)
        self.link, self.out, self.open, self.size = link, [], [], 0

    def handle_starttag(self, tag, attrs):
        if tag == "br":
            self.out.append("<br>")
            return
        if tag not in _INLINE:
            return
        given = dict(attrs)
        kept = {k: given[k] for k in _ATTRS.get(tag, ()) if given.get(k)}
        if tag == "a":
            href = kept.get("href", "")
            if not href.startswith(("#", "mailto:", "tel:")):
                kept["href"] = self.link(_web(href))
        text = "".join(f' {k}="{html.escape(v)}"' for k, v in kept.items())
        self.out.append(f"<{tag}{text}>")
        self.open.append(tag)

    def handle_endtag(self, tag):
        if tag in self.open:  # referme aussi les balises restées ouvertes dedans
            while self.open:
                last = self.open.pop()
                self.out.append(f"</{last}>")
                if last == tag:
                    break

    def handle_data(self, data):
        self.size += len(data)
        self.out.append(html.escape(data, quote=False))


def render_blocks(blocks: list[dict], link: Callable[[str], str] = lambda url: url) -> str:
    """``link`` reçoit chaque adresse cliquable et renvoie son lien de suivi."""
    used = {"text": 0, "blocks": 0, "media": 0}

    def count(key: str, amount: int, limit: int, message: str) -> None:
        used[key] += amount
        if used[key] > limit:
            raise BlockError(message)

    def text(value: object) -> str:
        parser = _Inline(link)
        parser.feed(str(value or ""))
        parser.close()
        while parser.open:
            parser.out.append(f"</{parser.open.pop()}>")
        count("text", parser.size, MAX_TEXT, f"Le texte dépasse {MAX_TEXT} caractères.")
        return "".join(parser.out)

    def cite(block: dict) -> str:
        return f"<cite>{text(block['author'])}</cite>" if block.get("author") else ""

    def media(item: dict, spoiler: bool = False) -> str:
        tag = _MEDIA[item["type"]]
        count("media", 1, MAX_MEDIA, "Trop de médias.")
        src = f'src="{html.escape(_web(item.get("url")))}"' + (" tg-spoiler" if spoiler else "")
        return f"<{tag} {src}/>" if tag == "img" else f"<{tag} {src}></{tag}>"

    def captioned(block: dict, inner: str) -> str:
        if not block.get("caption"):
            return inner
        return f"<figure>{inner}<figcaption>{text(block['caption'])}{cite(block)}</figcaption></figure>"

    def button(item: dict) -> str:
        label = str(item.get("label") or "").strip()[:64]
        if not label:
            raise BlockError("Chaque bouton doit avoir un nom.")
        style = _STYLES.get(item.get("color"), "primary")
        if item.get("kind") == "copy":
            value = html.escape(str(item.get("text") or "")[:256])
            return f'<tg-button type="copy_text" style="{style}" text="{value}">{html.escape(label)}</tg-button>'
        url = html.escape(link(_web(item.get("url"))))
        return f'<tg-button type="url" style="{style}" url="{url}">{html.escape(label)}</tg-button>'

    def one(block: dict, depth: int) -> str:
        kind = block.get("type")
        count("blocks", 1, MAX_BLOCKS, "Trop de blocs.")
        if kind == "heading":
            level = min(max(int(block.get("level", 3)), 1), 6)
            return f"<h{level}>{text(block.get('text'))}</h{level}>"
        if kind in ("paragraph", "footer"):
            tag = "p" if kind == "paragraph" else "footer"
            return f"<{tag}>{text(block.get('text'))}</{tag}>"
        if kind == "quote" and block.get("blocks"):
            if depth >= MAX_DEPTH:
                raise BlockError("Trop de blocs imbriqués.")
            return f"<blockquote>{''.join(one(c, depth + 1) for c in block['blocks'])}</blockquote>"
        if kind == "quote":
            extra = " expandable" if block.get("expandable") else ""
            return f"<blockquote{extra}>{text(block.get('text'))}{cite(block)}</blockquote>"
        if kind == "pullquote":
            return f"<aside>{text(block.get('text'))}{cite(block)}</aside>"
        if kind == "code":
            return f"<pre>{html.escape(str(block.get('text') or ''))}</pre>"
        if kind == "math":
            return f"<tg-math-block>{html.escape(str(block.get('text') or ''))}</tg-math-block>"
        if kind == "divider":
            return "<hr/>"
        if kind == "anchor":
            return f'<a name="{html.escape(str(block.get("name") or ""))}"></a>'
        if kind == "list":
            style, items = block.get("style"), []
            for item in block.get("items", []):
                count("blocks", 1, MAX_BLOCKS, "Trop de blocs.")
                box = ""
                if style == "check":
                    box = '<input type="checkbox" checked>' if item.get("checked") else '<input type="checkbox">'
                items.append(f"<li>{box}{text(item.get('text'))}</li>")
            tag = "ol" if style == "number" else "ul"
            return f"<{tag}>{''.join(items)}</{tag}>"
        if kind == "table":
            rows = block.get("rows", [])
            if any(len(row) > MAX_COLUMNS for row in rows):
                raise BlockError(f"Un tableau a au plus {MAX_COLUMNS} colonnes.")
            count("blocks", len(rows), MAX_BLOCKS, "Trop de blocs.")
            body = "".join("<tr>" + "".join(f"<td>{text(c)}</td>" for c in row) + "</tr>" for row in rows)
            caption = f"<caption>{text(block['caption'])}</caption>" if block.get("caption") else ""
            return f"<table bordered striped>{caption}{body}</table>"
        if kind == "details":
            if depth >= MAX_DEPTH:
                raise BlockError("Trop de blocs imbriqués.")
            opened = " open" if block.get("open") else ""
            inner = "".join(one(child, depth + 1) for child in block.get("blocks", []))
            return f"<details{opened}><summary>{text(block.get('title'))}</summary>{inner}</details>"
        if kind in _MEDIA:
            return captioned(block, media(block, bool(block.get("spoiler"))))
        if kind in ("collage", "slideshow"):
            inner = "".join(media(m) for m in block.get("media", []) if m.get("type") in ("image", "video"))
            caption = f"<figcaption>{text(block['caption'])}</figcaption>" if block.get("caption") else ""
            return f"<tg-{kind}>{inner}{caption}</tg-{kind}>"
        if kind == "map":
            lat, lon = float(block.get("lat", 999)), float(block.get("long", 999))
            if not (math.isfinite(lat + lon) and abs(lat) <= 90 and abs(lon) <= 180):
                raise BlockError("Position de carte invalide.")
            zoom = min(max(int(block.get("zoom", 14)), 13), 20)
            return captioned(block, f'<tg-map lat="{lat}" long="{lon}" zoom="{zoom}"/>')
        if kind == "buttons":
            align = block.get("align")
            attr = f' align="{align}"' if align in ("left", "center", "right") else ""
            return f"<tg-button-row{attr}>{''.join(map(button, block.get('buttons', [])[:8]))}</tg-button-row>"
        raise BlockError(f"Bloc inconnu : {kind}")

    def check(block: dict) -> None:
        """Refuse les blocs vides, que Telegram n'affiche pas ou rejette."""
        kind = block.get("type")
        needed = {"list": "items", "table": "rows", "details": "blocks", "buttons": "buttons",
                  "collage": "media", "slideshow": "media"}.get(kind)
        if kind in ("heading", "paragraph", "footer", "quote", "pullquote", "code", "math"):
            needed = "blocks" if kind == "quote" and "blocks" in block else "text"
        if needed and not str(block.get(needed) or "").strip("[] "):
            raise BlockError(f"Un bloc « {kind} » est vide : remplis-le ou supprime-le.")
        if kind == "details" or (kind == "quote" and "blocks" in block):
            for child in block["blocks"]:
                check(child)

    try:
        for block in blocks:
            check(block)
        return "".join(one(block, 0) for block in blocks)
    except (TypeError, KeyError, AttributeError, OverflowError) as exc:
        raise BlockError("Un bloc est mal formé.") from exc
    except BlockError:
        raise
    except ValueError as exc:
        raise BlockError("Une valeur de bloc est invalide.") from exc


def describe_blocks(blocks: list) -> str:
    """Tout ce que contient une publication, adresses comprises, en texte simple."""
    found: list[str] = []

    def walk(value: object, key: str = "") -> None:
        if isinstance(value, dict):
            for name, inner in value.items():
                if name not in ("type", "color", "kind", "align", "style", "_k"):
                    walk(inner, name)
        elif isinstance(value, list):
            for inner in value:
                walk(inner, key)
        elif isinstance(value, str) and value.strip():
            found.append(value.strip())

    walk(blocks)
    return "\n".join(found)
