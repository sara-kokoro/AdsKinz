"""Série quotidienne continue (jours vides = 0) pour les graphiques."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from decimal import Decimal


def build_series(rows, days: int = 30) -> list[dict]:
    """``rows`` : (jour, vues, clics, montant). Renvoie ``days`` points, du plus ancien à aujourd'hui."""
    by_day: dict[date, tuple] = {}
    for day, impressions, clicks, amount in rows:
        key = day.date() if isinstance(day, datetime) else day
        by_day[key] = (int(impressions or 0), int(clicks or 0), Decimal(amount or 0))
    today = datetime.now(UTC).date()
    series = []
    for offset in range(days - 1, -1, -1):
        day = today - timedelta(days=offset)
        impressions, clicks, amount = by_day.get(day, (0, 0, Decimal("0")))
        series.append(
            {"date": day.isoformat(), "impressions": impressions, "clicks": clicks, "amount": float(amount)}
        )
    return series
