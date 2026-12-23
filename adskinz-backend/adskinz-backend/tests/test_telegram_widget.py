"""Telegram Login Widget signature check (no database needed)."""

import hashlib
import hmac

from app.services.telegram_auth import verify_login_widget

TOKEN = "123456:TEST-TOKEN"
NOW = 1_700_000_100


def _signed(**extra):
    data = {"id": 123456789, "first_name": "Jessika", "username": "jessika", "auth_date": 1_700_000_000, **extra}
    check = "\n".join(f"{k}={data[k]}" for k in sorted(data))
    secret = hashlib.sha256(TOKEN.encode()).digest()
    data["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return data


def test_valid_payload():
    assert verify_login_widget(_signed(), TOKEN, 86400, now=NOW) == "ok"


def test_optional_fields_are_part_of_the_signature():
    assert verify_login_widget(_signed(last_name="K", photo_url="https://t.me/i/u.jpg"), TOKEN, 86400, now=NOW) == "ok"


def test_tampered_payload_is_invalid():
    data = _signed()
    data["first_name"] = "Mallory"
    assert verify_login_widget(data, TOKEN, 86400, now=NOW) == "invalid"


def test_wrong_bot_token_is_invalid():
    assert verify_login_widget(_signed(), "999:OTHER", 86400, now=NOW) == "invalid"


def test_missing_hash_or_token():
    data = _signed()
    data.pop("hash")
    assert verify_login_widget(data, TOKEN, 86400, now=NOW) == "invalid"
    assert verify_login_widget(_signed(), "", 86400, now=NOW) == "invalid"


def test_old_payload_is_expired():
    assert verify_login_widget(_signed(), TOKEN, 86400, now=NOW + 200_000) == "expired"


def test_none_fields_are_ignored():
    data = _signed()
    data["last_name"] = None
    assert verify_login_widget(data, TOKEN, 86400, now=NOW) == "ok"
