"""Channel category auto-detection.

Two layers, in order:

1. ``keyword_categorize`` — free, instant, no external call. Scores the
   channel's name/description against a keyword dictionary per category.
   This alone resolves the large majority of channels (most channel names
   are pretty on-the-nose: "Crypto Signals FR", "Meme Zone", "ZFlix-Team").
2. ``ai_categorize`` — only used when step 1 finds no confident match.
   Asks OpenRouter to pick exactly one category from our closed list
   (``CHANNEL_CATEGORIES``), never a free-form string, so the result is
   always safe to store as-is.

Both return one of ``CHANNEL_CATEGORIES`` or ``None``.
"""

from __future__ import annotations

import logging
import re
import time

from app.core.enums import AD_LANGUAGES, CHANNEL_CATEGORIES
from app.services import telegram_web
from app.services import openrouter_service

logger = logging.getLogger(__name__)

# Keyword -> category. Lowercase, matched as whole words against the
# channel's name + description (any language mixed in is fine — publishers
# write channel names in FR/EN/RU/etc, so the list intentionally mixes them).
_KEYWORDS: dict[str, tuple[str, ...]] = {
    "news_media": ("news", "actu", "actualit", "media", "média", "presse", "journal", "info24", "breaking"),
    "entertainment": ("fun", "entertain", "divertissement", "show", "buzz"),
    "movies_tv": ("film", "movie", "cinema", "cinéma", "series", "série", "flix", "netflix", "anime", "drama", "tv"),
    "music": ("music", "musique", "song", "chanson", "beats", "rap", "hiphop", "playlist", "dj "),
    "gaming": ("game", "gaming", "jeux", "jeu vidéo", "esport", "fortnite", "cs2", "pubg", "valorant", "minecraft"),
    "tech": ("tech", "technolog", "gadget", "programming", "code", "dev", "coding", "ai ", "ia ", "startup"),
    "crypto_finance": ("crypto", "bitcoin", "btc", "eth", "nft", "trading", "forex", "signals", "signaux", "airdrop", "ton coin", "defi"),
    "business": ("business", "entrepreneur", "marketing", "affaires", "ecommerce", "e-commerce", "vente"),
    "education": ("cours", "course", "learn", "apprendre", "education", "école", "formation", "tutorial", "tuto"),
    "science": ("science", "espace", "space", "physique", "biologie", "recherche"),
    "sports": ("sport", "foot", "football", "basket", "nba", "ligue", "match", "fitness training"),
    "health_fitness": ("health", "santé", "fitness", "musculation", "workout", "nutrition", "wellness", "gym"),
    "beauty_fashion": ("beauty", "beauté", "fashion", "mode", "makeup", "maquillage", "style"),
    "food": ("food", "cuisine", "recette", "recipe", "restaurant", "cooking"),
    "travel": ("travel", "voyage", "tourism", "tourisme", "trip"),
    "art_design": ("art", "design", "dessin", "illustration", "graphisme"),
    "photography": ("photo", "photography", "photographie"),
    "books_literature": ("book", "livre", "literature", "littérature", "roman", "poésie", "poem"),
    "humor_memes": ("meme", "mème", "humour", "humor", "joke", "blague", "comedy"),
    "lifestyle": ("lifestyle", "vie quotidienne", "daily life", "motivation", "citations", "quotes"),
    "family_kids": ("famille", "family", "enfant", "kids", "parenting", "maman", "papa"),
    "spirituality": ("islam", "coran", "quran", "bible", "église", "spiritualit", "religion", "priere", "prière", "dua"),
    "politics": ("politi", "gouvernement", "government", "élection", "election"),
    "automotive": ("auto", "voiture", "car ", "moto", "tuning"),
    "real_estate": ("immobilier", "real estate", "immo", "appartement", "logement"),
    "adult": ("adulte", "adult", "nsfw", "18+", "xxx", "onlyfans"),
}


def keyword_categorize(name: str, description: str | None = None) -> str | None:
    """Score name/description against the keyword dictionary. Returns the
    best-scoring category, or None if nothing matched at all."""
    haystack = f" {name} {description or ''} ".lower()
    best_category: str | None = None
    best_score = 0
    for category, keywords in _KEYWORDS.items():
        score = sum(1 for kw in keywords if kw in haystack)
        if score > best_score:
            best_score = score
            best_category = category
    return best_category


async def ai_categorize(name: str, description: str | None = None) -> str | None:
    """Ask the AI to pick one category from CHANNEL_CATEGORIES. Never raises
    to the caller — a classification miss just leaves category unset."""
    if not openrouter_service.is_configured():
        return None
    allowed = ", ".join(CHANNEL_CATEGORIES)
    prompt = (
        "Pick exactly one category for this Telegram channel from this list, "
        f"and reply with only that exact word, nothing else: {allowed}.\n\n"
        f"Channel name: {name}\nDescription: {description or '(none)'}"
    )
    try:
        text, _ = await openrouter_service._chat(  # noqa: SLF001 — internal reuse
            [
                {"role": "system", "content": "You are a strict single-label classifier. Reply with one word only."},
                {"role": "user", "content": prompt},
            ],
            temperature=0.0,
            max_tokens=10,
        )
    except Exception as exc:  # pragma: no cover — best-effort fallback
        logger.warning("ai_categorize.failed error=%s", exc)
        return None
    picked = re.sub(r"[^a-z_]", "", (text or "").strip().lower())
    return picked if picked in CHANNEL_CATEGORIES else None


async def detect_category(name: str, description: str | None = None) -> tuple[str | None, str]:
    """Full pipeline. Returns ``(category, source)`` where source is
    ``"keywords"``, ``"ai"`` or ``"none"``."""
    hit = keyword_categorize(name, description)
    if hit:
        return hit, "keywords"
    hit = await ai_categorize(name, description)
    if hit:
        return hit, "ai"
    return None, "none"


_posts: dict[int, tuple[float, list[str]]] = {}
_suggestions: dict[int, tuple[float, str | None]] = {}
_languages: dict[int, tuple[float, str | None]] = {}


async def recent_posts(chat_id: int, username: str | None = None) -> list[str]:
    """20 derniers posts : page publique, sinon lecture par le bot (canal privé)."""
    cached = _posts.get(chat_id)
    if cached and time.monotonic() - cached[0] < 600:
        return cached[1]
    from app.bot.aiogram_bot import latest_message_id
    from app.mtproto.client import start_bot_client

    texts: list[str] = await telegram_web.public_posts(username) if username else []
    if not texts:
        try:
            client = await start_bot_client()
            last_id = await latest_message_id(chat_id) if client else None
            if last_id:
                ids = list(range(max(1, last_id - 40), last_id))
                messages = await client.get_messages(chat_id, message_ids=ids) if ids else []
                for message in reversed(messages):
                    text = getattr(message, "text", None) or getattr(message, "caption", None)
                    if text:
                        texts.append(str(text)[:300])
                    if len(texts) == 20:
                        break
        except Exception as exc:  # noqa: BLE001 - la suggestion reste facultative
            logger.warning("category.posts_failed chat=%s error=%s", chat_id, exc)
    _posts[chat_id] = (time.monotonic(), texts)
    return texts


async def suggest_from_posts(chat_id: int, name: str, username: str | None = None) -> str | None:
    cached = _suggestions.get(chat_id)
    if cached and time.monotonic() - cached[0] < 600:
        return cached[1]
    texts = await recent_posts(chat_id, username)
    picked = await ai_categorize(name, "Recent posts:\n" + "\n---\n".join(texts) if texts else None)
    picked = picked or keyword_categorize(name)
    _suggestions[chat_id] = (time.monotonic(), picked)
    return picked


_STOPWORDS = {
    "fr": {"le", "la", "les", "des", "est", "pour", "une", "vous", "avec", "et"},
    "en": {"the", "and", "is", "for", "you", "with", "this", "are", "of", "to"},
    "es": {"el", "los", "para", "una", "con", "por", "que", "las", "del", "y"},
    "pt": {"não", "uma", "com", "você", "os", "em", "mais", "dos", "é", "seu"},
    "id": {"yang", "dan", "di", "untuk", "dengan", "ini", "itu", "dari", "ke", "ada"},
    "tr": {"ve", "bir", "bu", "için", "ile", "çok", "daha", "olan", "gibi", "de"},
}


def _guess_language(texts: list[str]) -> str | None:
    """Repli sans IA : alphabet, puis mots courants."""
    body = " ".join(texts).lower()
    letters = [c for c in body if c.isalpha()]
    if len(letters) < 40:
        return None
    for code, low, high in (("ar", "\u0600", "\u06ff"), ("hi", "\u0900", "\u097f"), ("zh", "\u4e00", "\u9fff")):
        if sum(low <= c <= high for c in letters) > len(letters) * 0.3:
            return code
    if sum("\u0400" <= c <= "\u04ff" for c in letters) > len(letters) * 0.3:
        return "uk" if any(c in body for c in "їєґ") else "ru"
    words = re.findall(r"\w+", body)
    score = {code: sum(w in vocab for w in words) for code, vocab in _STOPWORDS.items()}
    best = max(score, key=score.__getitem__)
    return best if score[best] >= 3 else None


async def suggest_language(chat_id: int, username: str | None = None) -> str | None:
    cached = _languages.get(chat_id)
    if cached and time.monotonic() - cached[0] < 600:
        return cached[1]
    texts = await recent_posts(chat_id, username)
    allowed = [code for code in AD_LANGUAGES if code != "all"]
    picked = None
    if texts and openrouter_service.is_configured():
        try:
            reply, _ = await openrouter_service._chat(  # noqa: SLF001
                [
                    {"role": "system", "content": "Reply with one language code only."},
                    {"role": "user", "content": f"Main language of these posts, among {', '.join(allowed)}:\n" + "\n---\n".join(texts)},
                ],
                temperature=0.0,
                max_tokens=5,
            )
            code = re.sub(r"[^a-z]", "", (reply or "").lower())[:2]
            picked = code if code in allowed else None
        except Exception as exc:  # noqa: BLE001
            logger.warning("language.ai_failed error=%s", exc)
    picked = picked or _guess_language(texts)
    _languages[chat_id] = (time.monotonic(), picked)
    return picked
