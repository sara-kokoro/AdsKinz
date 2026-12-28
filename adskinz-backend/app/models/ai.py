"""Usages d'AdsKinz AI : sert aux quotas, au coût et à l'historique."""

from __future__ import annotations

import uuid
from decimal import Decimal

from sqlalchemy import ForeignKey, Index, Numeric, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base, TimestampMixin, UUIDPrimaryKeyMixin, UpdatedAtMixin


class AiUsage(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "ai_usages"
    __table_args__ = (Index("ix_ai_usages_owner_period", "advertiser_id", "period"),)

    advertiser_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("advertisers.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(20), nullable=False)
    period: Mapped[str] = mapped_column(String(7), nullable=False)  # AAAA-MM (UTC)
    cost_usd: Mapped[Decimal] = mapped_column(Numeric(10, 6), nullable=False, default=Decimal("0"))
    request: Mapped[dict] = mapped_column(JSONB, nullable=False)
    result: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
