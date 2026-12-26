"""Langue de l'interface choisie par l'utilisateur (en-tête X-App-Language)."""

from __future__ import annotations

from contextvars import ContextVar

SUPPORTED = ("fr", "en")
request_language: ContextVar[str | None] = ContextVar("request_language", default=None)


def normalize(value: str | None) -> str | None:
    value = (value or "").strip().lower()[:2]
    return value if value in SUPPORTED else None
