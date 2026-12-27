"""Campaign, creative and creative-translation models."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.config import settings
from app.core.enums import CampaignFormat, CampaignStatus
from app.database import Base, TimestampMixin, UUIDPrimaryKeyMixin, UpdatedAtMixin

if TYPE_CHECKING:
    from app.models.accounts import Advertiser
    from app.models.tracking import Click, ScheduledPost


class Campaign(Base, UUIDPrimaryKeyMixin, TimestampMixin, UpdatedAtMixin):
    __tablename__ = "campaigns"
    __table_args__ = (
        CheckConstraint(
            "format IN ('native_post', 'interstitial', 'pop_interstitial', 'mixed')",
            name="format_valid",
        ),
        CheckConstraint(
            "status IN ('pending_review', 'active', 'paused', "
            "'paused_insufficient_balance', 'stopped', 'rejected')",
            name="status_valid",
        ),
        CheckConstraint("cpm_bid >= 0.50", name="cpm_min"),
        # total_budget is an isolated pot funded from the advertiser's wallet.
        # A brand-new campaign starts at $0 and is funded via a top-up
        # (min settings.MIN_CAMPAIGN_TOPUP per top-up), so 0 is a valid state.
        CheckConstraint("total_budget >= 0.00", name="budget_min"),
        CheckConstraint(
            "daily_budget IS NULL OR daily_budget >= 1.80", name="daily_budget_min"
        ),
        CheckConstraint(
            "cpc_bid IS NULL OR (cpc_bid >= 0.010 AND cpc_bid <= 1.00)", name="cpc_bid_range"
        ),
        CheckConstraint("spent_usd >= 0", name="spent_non_negative"),
        Index("ix_campaigns_advertiser_status", "advertiser_id", "status"),
        # Covering index for the ad auction: status + format + language, ordered by bid.
        Index("ix_campaigns_auction", "status", "format", "target_language", "cpm_bid"),
    )

    advertiser_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("advertisers.id", ondelete="CASCADE"), nullable=False, index=True
    )

    name: Mapped[str] = mapped_column(String(160), nullable=False, default="Untitled campaign")
    format: Mapped[str] = mapped_column(String(24), nullable=False)
    # No moderation: a campaign is live as soon as it exists. It only serves
    # once it has budget (see ``is_servable``).
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default=CampaignStatus.ACTIVE.value,
        server_default=CampaignStatus.ACTIVE.value,
    )
    target_language: Mapped[str] = mapped_column(
        String(8), nullable=False, default="all", server_default="all"
    )
    # Optional targeting. NULL = every category (recommended: maximum reach).
    category: Mapped[str | None] = mapped_column(String(32))

    # Legacy single-creative columns. They now MIRROR the first active
    # creative (see ``creative_service.sync_primary_creative``) so admin views
    # and older code keep working. The source of truth is ``creatives``.
    image_url: Mapped[str | None] = mapped_column(Text)
    title: Mapped[str | None] = mapped_column(String(56))
    brand_name: Mapped[str | None] = mapped_column(String(40))
    ad_text: Mapped[str] = mapped_column(Text, nullable=False)
    ai_generated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    button_label: Mapped[str] = mapped_column(String(40), nullable=False)
    destination_url: Mapped[str] = mapped_column(Text, nullable=False)

    # Economics
    cpm_bid: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    # Optional cost-per-click bid; when set, the ad can compete on a CPC
    # basis instead of (or alongside) the CPM auction.
    cpc_bid: Mapped[Decimal] = mapped_column(
        Numeric(6, 3), nullable=False, default=Decimal("0.01"), server_default="0.01"
    )
    # Isolated budget actually reserved for this campaign, moved out of the
    # advertiser's wallet balance on creation (starts at 0) and on every
    # top-up. Never touched by the shared wallet again once reserved.
    total_budget: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00"), server_default="0"
    )
    # Part of ``total_budget`` that was paid from the advertiser's EARNED
    # balance (the rest came from the deposited balance). Used to refund an
    # unspent budget proportionally, so a deposit can never be turned into
    # withdrawable earnings by going through a campaign.
    funded_from_earned_usd: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00"), server_default="0"
    )
    daily_budget: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    spent_usd: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00"), server_default="0"
    )

    # Counters (denormalised for dashboard reads)
    impressions: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    clicks: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")

    # Moderation
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewed_by_admin_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("admin_users.id", ondelete="SET NULL")
    )
    translations_generated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    submitted_ip_hash: Mapped[str | None] = mapped_column(String(64))

    # Set when we email the advertiser that this campaign's remaining budget
    # dropped under settings.CAMPAIGN_LOW_BALANCE_THRESHOLD; cleared once the
    # campaign is topped back up above it, so the alert can fire again later.
    low_balance_alerted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    advertiser: Mapped["Advertiser"] = relationship(back_populates="campaigns", lazy="joined")
    creatives: Mapped[list["CampaignCreative"]] = relationship(
        back_populates="campaign",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="CampaignCreative.position",
    )
    translations: Mapped[list["CampaignTranslation"]] = relationship(
        back_populates="campaign", cascade="all, delete-orphan", lazy="selectin"
    )
    scheduled_posts: Mapped[list["ScheduledPost"]] = relationship(
        back_populates="campaign", cascade="all, delete-orphan", lazy="noload"
    )
    clicks_rel: Mapped[list["Click"]] = relationship(
        back_populates="campaign", cascade="all, delete-orphan", lazy="noload"
    )
    daily_spends: Mapped[list["CampaignDailySpend"]] = relationship(
        back_populates="campaign", cascade="all, delete-orphan", lazy="noload"
    )

    # ------------------------------------------------------------------ #
    # Derived properties
    # ------------------------------------------------------------------ #
    @property
    def remaining_budget(self) -> Decimal:
        return max(Decimal("0.00"), self.total_budget - self.spent_usd)

    @property
    def is_exhausted(self) -> bool:
        return self.spent_usd >= self.total_budget

    @property
    def ctr(self) -> float:
        return round(self.clicks / self.impressions * 100, 4) if self.impressions else 0.0

    @property
    def cost_per_impression(self) -> Decimal:
        """CPM is priced per 1000 impressions."""
        return (self.cpm_bid / Decimal("1000")).quantize(Decimal("0.000001"))

    def is_servable(self) -> bool:
        return self.status == CampaignStatus.ACTIVE.value and not self.is_exhausted

    def matches_language(self, lang: str | None) -> bool:
        if self.target_language == "all":
            return True
        return bool(lang) and self.target_language == lang

    def matches_category(self, category: str | None) -> bool:
        """No category on the campaign means it goes everywhere."""
        if not self.category:
            return True
        return bool(category) and self.category == category

    @property
    def active_creatives(self) -> list["CampaignCreative"]:
        return [c for c in self.creatives if c.is_active]

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Campaign {self.name} {self.status}>"


class CampaignCreative(Base, UUIDPrimaryKeyMixin, TimestampMixin, UpdatedAtMixin):
    """One ad variant of a campaign (max ``settings.MAX_CREATIVES_PER_CAMPAIGN``).

    Price, budget, language, category and status belong to the campaign; a
    creative only carries what the audience sees. Creatives rotate evenly:
    the active one served the fewest times goes next.
    """

    __tablename__ = "campaign_creatives"
    __table_args__ = (Index("ix_campaign_creatives_campaign", "campaign_id", "position"),)

    campaign_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    title: Mapped[str | None] = mapped_column(String(56))
    brand_name: Mapped[str | None] = mapped_column(String(40))
    ad_text: Mapped[str] = mapped_column(Text, nullable=False)
    button_label: Mapped[str] = mapped_column(String(40), nullable=False)
    destination_url: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[str | None] = mapped_column(Text)
    blocks: Mapped[list | None] = mapped_column(JSONB(none_as_null=True))

    @validates("ad_text")
    def _drop_stale_blocks(self, _key, value):
        # Un texte modifié à l'ancienne remplace la mise en page en blocs.
        if self.ad_text is not None and value != self.ad_text:
            self.blocks = None
        return value

    ad_format: Mapped[str] = mapped_column(String(10), nullable=False, default="classic", server_default="classic")
    button_color: Mapped[str] = mapped_column(String(5), nullable=False, default="blue", server_default="blue")
    ai_generated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    # Rotation counter + per-creative stats.
    served_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    clicks: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    translations_generated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )

    campaign: Mapped["Campaign"] = relationship(back_populates="creatives")

    @property
    def ctr(self) -> float:
        return round(self.clicks / self.served_count * 100, 2) if self.served_count else 0.0

    def __repr__(self) -> str:  # pragma: no cover
        return f"<CampaignCreative {self.id} active={self.is_active}>"


class CampaignTranslation(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Creative text pre-translated when a creative is created or edited.

    Nothing translates at impression time — the serving path only reads.
    """

    __tablename__ = "campaign_translations"
    __table_args__ = (
        UniqueConstraint("creative_id", "lang_code", name="uq_campaign_translations_creative_lang"),
        Index("ix_campaign_translations_lookup", "campaign_id", "lang_code"),
    )

    campaign_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False
    )
    creative_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("campaign_creatives.id", ondelete="CASCADE"), nullable=False
    )
    lang_code: Mapped[str] = mapped_column(String(8), nullable=False)
    translated_text: Mapped[str] = mapped_column(Text, nullable=False)
    translated_button_label: Mapped[str | None] = mapped_column(String(60))
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="groq", server_default="groq")

    campaign: Mapped["Campaign"] = relationship(back_populates="translations")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<CampaignTranslation {self.lang_code}>"


class CampaignDailySpend(Base, UUIDPrimaryKeyMixin):
    """Per-day spend, used to enforce ``daily_budget`` without scanning events."""

    __tablename__ = "campaign_daily_spend"
    __table_args__ = (
        UniqueConstraint("campaign_id", "spend_date", name="uq_campaign_daily_spend_campaign_date"),
        Index("ix_campaign_daily_spend_date", "spend_date"),
    )

    campaign_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False
    )
    spend_date: Mapped[date] = mapped_column(Date, nullable=False)
    amount_usd: Mapped[Decimal] = mapped_column(
        Numeric(10, 4), nullable=False, default=Decimal("0"), server_default="0"
    )
    impressions: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    clicks: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")

    campaign: Mapped["Campaign"] = relationship(back_populates="daily_spends")


def campaign_format_from_frontend(value: str) -> str:
    """Map the frontend's wizard format values onto the storage enum.

    The ``pop`` format is retired: only ``channel`` (post) and
    ``interstitial`` remain.
    """
    return {
        "channel": CampaignFormat.NATIVE_POST.value,
        "native_post": CampaignFormat.NATIVE_POST.value,
        "interstitial": CampaignFormat.INTERSTITIAL.value,
        "mixed": CampaignFormat.MIXED.value,
    }.get(value, value)


def campaign_format_to_frontend(value: str) -> str:
    return {
        CampaignFormat.NATIVE_POST.value: "channel",
        CampaignFormat.INTERSTITIAL.value: "interstitial",
        # Legacy rows are migrated to interstitial; kept as a safe fallback.
        CampaignFormat.POP_INTERSTITIAL.value: "interstitial",
    }.get(value, value)


def campaign_status_to_frontend(value: str) -> str:
    """The frontend uses `paused_balance`; storage uses the explicit form."""
    if value == CampaignStatus.PAUSED_INSUFFICIENT_BALANCE.value:
        return "paused_balance"
    return value


def utc_today() -> date:
    return datetime.now(UTC).date()


__all__ = [
    "Campaign",
    "CampaignCreative",
    "CampaignDailySpend",
    "CampaignTranslation",
    "campaign_format_from_frontend",
    "campaign_format_to_frontend",
    "campaign_status_to_frontend",
    "settings",
    "utc_today",
]
