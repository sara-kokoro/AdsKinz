"""Auto-promotion AdsKinz : pubs maison lancées depuis la console (non facturées)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class HouseAd(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "house_ads"

    title: Mapped[str] = mapped_column(String(80), nullable=False)
    text_fr: Mapped[str] = mapped_column(Text, nullable=False)
    text_en: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(1024))
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft")
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class HousePost(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "house_posts"

    house_ad_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("house_ads.id", ondelete="CASCADE"), index=True)
    channel_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("channels.id", ondelete="CASCADE"), index=True)
    chat_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    message_id: Mapped[int | None] = mapped_column(BigInteger)  # NULL = envoi échoué
    posted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
