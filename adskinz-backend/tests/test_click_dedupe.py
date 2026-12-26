"""Deux lecteurs d'une même publication doivent compter pour deux clics."""

import asyncio

from app.services import fraud_service


class _Result:
    def scalar_one(self):
        return 0


class _Session:
    async def execute(self, _statement):
        return _Result()


def test_dedupe_is_per_visitor(monkeypatch):
    seen: set[str] = set()

    async def claim(key, ttl):
        new = key not in seen
        seen.add(key)
        return new

    async def velocity(_ip, window):
        return 1

    monkeypatch.setattr(fraud_service, "claim_once", claim)
    monkeypatch.setattr(fraud_service, "click_velocity", velocity)

    def billable(ip, agent):
        score, _ = asyncio.run(
            fraud_service.score_click(
                _Session(), tracking_id="abc123", ip_hash=ip,
                user_agent=agent, referer=None,
            )
        )
        return fraud_service.should_bill(score)

    android = "Mozilla/5.0 (Linux; Android 13) Chrome/159"
    iphone = "Mozilla/5.0 (iPhone) Safari/605"
    assert billable("ip1", android)
    assert billable("ip1", iphone)
    assert billable("ip2", android)
    assert not billable("ip1", android)
    assert not billable("ip3", "TelegramBot (like TwitterBot)")
