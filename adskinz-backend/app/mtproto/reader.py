"""Lecture des messages d'un canal : le bot d'abord, le compte utilisateur en secours."""

from __future__ import annotations

import logging
from typing import Any

from app.mtproto.client import start_bot_client, start_client

logger = logging.getLogger(__name__)


def _as_list(messages: Any) -> list:
    return messages if isinstance(messages, list) else [messages]


async def fetch_messages(chat_id: int, ids: list[int], username: str | None = None) -> list:
    """Lève une exception si aucune des deux sessions ne peut lire le canal.

    Un canal privé n'est jamais rejoint par le compte utilisateur.
    """
    bot_error: Exception | None = None
    bot_messages: list | None = None
    bot = await start_bot_client()
    if bot is not None:
        try:
            bot_messages = _as_list(await bot.get_messages(chat_id, message_ids=ids))
            if any(getattr(m, "views", None) is not None for m in bot_messages):
                return bot_messages
        except Exception as exc:  # noqa: BLE001
            bot_error = exc
            logger.warning("reader.bot_failed chat=%s error=%s", chat_id, exc)

    user = await start_client()
    if user is None:
        if bot_messages is not None:
            return bot_messages
        raise bot_error or RuntimeError("No MTProto session available.")
    try:
        return _as_list(await user.get_messages(chat_id, message_ids=ids))
    except Exception:
        if not username:
            raise
        # Canal public : résoudre le @username suffit, sans le rejoindre.
        await user.get_chat(username.lstrip("@"))
        return _as_list(await user.get_messages(chat_id, message_ids=ids))
