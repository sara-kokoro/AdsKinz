"""Advertiser-facing schemas: campaigns, stats, creative generation."""

from __future__ import annotations

import re
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import Field, HttpUrl, computed_field, field_validator, model_validator

from app.config import settings
from app.core.enums import AD_LANGUAGES, BUTTON_LABELS, CHANNEL_CATEGORIES
from app.core.html_format import validate_ad_html
from app.schemas.common import APIModel, RequestModel

# Advertiser-facing ad-copy cap. Kept comfortably under Telegram's 1024-char
# photo-caption hard limit so the fixed "#ad ... AdsKinz" footer
# (app.bot.aiogram_bot._AD_FOOTER) always still fits without ever having to
# truncate the advertiser's own text at post time.
AD_TEXT_MAX_LENGTH = 900

# "teaser" and "pop" are retired: a campaign is a channel post or an interstitial.
FrontendFormat = Literal["channel", "interstitial", "mixed"]
FrontendStatus = Literal[
    "pending_review", "active", "paused", "paused_balance", "stopped", "rejected"
]

_URL_RE = re.compile(r"^https://[^\s/$.?#].[^\s]*$", re.IGNORECASE)


def _validate_destination(value: str) -> str:
    """Only https, and never a link back into our own tracker."""
    value = value.strip()
    if not _URL_RE.match(value):
        raise ValueError("Destination URL must be a valid https:// address.")
    if len(value) > 2048:
        raise ValueError("Destination URL is too long.")
    lowered = value.lower()
    for banned in ("javascript:", "data:", "vbscript:"):
        if banned in lowered:
            raise ValueError("Destination URL scheme is not allowed.")
    if "/t/" in lowered and settings.PUBLIC_BASE_URL.lower().replace("https://", "") in lowered:
        raise ValueError("Destination URL cannot point at the AdsKinz tracker.")
    return value


def _decimal_from_number(value: object) -> object:
    """Coerce a JSON float to Decimal via its string form before validation.

    FastAPI parses JSON bodies to plain Python floats before Pydantic ever
    sees them. Handing a float straight to a Decimal field keeps the float's
    exact binary value (e.g. 1.7 becomes
    Decimal('1.6999999999999999555910790149937383830547332763671875')),
    which then fails a ">= 1.70" comparison even though the advertiser typed
    exactly the minimum. Going through str() first rounds to what the user
    actually typed/see (str(1.7) == "1.7"), matching human expectations.
    """
    if isinstance(value, float):
        return Decimal(str(value))
    return value


# --------------------------------------------------------------------------- #
# Shared helpers
# --------------------------------------------------------------------------- #
def _cpm_bounds(fmt: str) -> tuple[Decimal, Decimal, Decimal]:
    """(floor, default, ceiling) of the CPM for a campaign format."""
    # Mixte : le plancher interstitiel, pour ne pas sous-payer les mini apps.
    if fmt in ("interstitial", "mixed"):
        return (
            settings.MIN_CPM_BID_INTERSTITIAL,
            settings.DEFAULT_CPM_BID_INTERSTITIAL,
            settings.MAX_CPM_BID,
        )
    return settings.MIN_CPM_BID_POST, settings.DEFAULT_CPM_BID_POST, settings.MAX_CPM_BID


def check_cpm_for_format(fmt: str, value: Decimal) -> Decimal:
    """Round to cents, then enforce the per-format floor and the ceiling."""
    value = value.quantize(Decimal("0.01"))
    floor, _, ceiling = _cpm_bounds(fmt)
    if value < floor:
        raise ValueError(f"CPM bid must be at least ${floor} for this format.")
    if value > ceiling:
        raise ValueError(f"CPM bid cannot exceed ${ceiling}.")
    return value


def _clean_category(value: str | None) -> str | None:
    """Empty / "all" means no targeting (every category)."""
    if value is None:
        return None
    value = value.strip().lower()
    if value in ("", "all", "any", "none"):
        return None
    if value not in CHANNEL_CATEGORIES:
        raise ValueError("Unknown category.")
    return value


def _check_button(value: str) -> str:
    if value not in BUTTON_LABELS:
        raise ValueError("Button label is not part of the allowed set.")
    return value


# --------------------------------------------------------------------------- #
# Requests
# --------------------------------------------------------------------------- #
class CreativeInput(RequestModel):
    """One ad variant. Used when creating a campaign and when adding a creative."""

    title: str | None = Field(default=None, min_length=3, max_length=56)
    brand_name: str | None = Field(default=None, max_length=40, alias="brandName")
    ad_text: str = Field(min_length=10, max_length=AD_TEXT_MAX_LENGTH, alias="copy")
    button_label: str = Field(max_length=40, alias="buttonLabel")
    destination_url: str = Field(alias="destinationUrl")
    image_url: str | None = Field(default=None, alias="imageUrl")
    ai_generated: bool = Field(default=False, alias="aiGenerated")
    is_active: bool = Field(default=True, alias="isActive")

    _check_url = field_validator("destination_url")(_validate_destination)
    _check_label = field_validator("button_label")(_check_button)

    @field_validator("ad_text")
    @classmethod
    def _valid_html(cls, value: str) -> str:
        validate_ad_html(value)
        return value


class CreativeUpdateRequest(RequestModel):
    """Partial update of one creative; ``isActive`` enables / disables it."""

    title: str | None = Field(default=None, min_length=3, max_length=56)
    brand_name: str | None = Field(default=None, max_length=40, alias="brandName")
    ad_text: str | None = Field(default=None, min_length=10, max_length=AD_TEXT_MAX_LENGTH, alias="copy")
    button_label: str | None = Field(default=None, max_length=40, alias="buttonLabel")
    destination_url: str | None = Field(default=None, alias="destinationUrl")
    image_url: str | None = Field(default=None, alias="imageUrl")
    is_active: bool | None = Field(default=None, alias="isActive")

    @field_validator("destination_url")
    @classmethod
    def _check_url(cls, value: str | None) -> str | None:
        return _validate_destination(value) if value else None

    @field_validator("button_label")
    @classmethod
    def _known_label(cls, value: str | None) -> str | None:
        return _check_button(value) if value else None

    @field_validator("ad_text")
    @classmethod
    def _valid_html(cls, value: str | None) -> str | None:
        if value is not None:
            validate_ad_html(value)
        return value


class CampaignCreateRequest(RequestModel):
    name: str = Field(min_length=3, max_length=160)
    format: FrontendFormat = "channel"
    target_language: str = Field(default="all", alias="language")
    # Optional. Omitted / "all" = shown everywhere (best reach, recommended).
    category: str | None = Field(default=None)
    creatives: list[CreativeInput] = Field(
        min_length=1, max_length=settings.MAX_CREATIVES_PER_CAMPAIGN
    )
    # No budget field: every campaign is created with an isolated balance of
    # $0 and is funded afterwards through the top-up ("addBudget") flow.
    daily_budget: Decimal | None = Field(default=None, alias="dailyBudget")
    # One price for the whole campaign (shared by all its creatives). When
    # omitted, the default of the chosen format applies.
    cpm_bid: Decimal | None = Field(default=None, alias="cpm")
    cpc_bid: Decimal = Field(default_factory=lambda: settings.DEFAULT_CPC_BID, alias="cpc")

    _coerce_cpm = field_validator("cpm_bid", mode="before")(_decimal_from_number)
    _coerce_cpc = field_validator("cpc_bid", mode="before")(_decimal_from_number)
    _coerce_daily = field_validator("daily_budget", mode="before")(_decimal_from_number)

    @field_validator("category")
    @classmethod
    def _known_category(cls, value: str | None) -> str | None:
        return _clean_category(value)

    @field_validator("target_language")
    @classmethod
    def _known_language(cls, value: str) -> str:
        value = (value or "all").strip().lower()
        if value in AD_LANGUAGES:
            return value
        # The wizard may send display labels ("All languages", "French").
        label_map = {
            "all languages": "all", "english": "en", "french": "fr", "russian": "ru",
            "chinese (simplified)": "zh", "spanish": "es", "portuguese": "pt",
            "arabic": "ar", "hindi": "hi", "indonesian": "id", "turkish": "tr",
            "ukrainian": "uk",
        }
        resolved = label_map.get(value)
        if resolved is None:
            raise ValueError("Unsupported target language.")
        return resolved

    @field_validator("cpc_bid")
    @classmethod
    def _cpc_range(cls, value: Decimal) -> Decimal:
        value = value.quantize(Decimal("0.001"))
        if value < settings.MIN_CPC_BID or value > settings.MAX_CPC_BID:
            raise ValueError(
                f"CPC bid must be between ${settings.MIN_CPC_BID} and ${settings.MAX_CPC_BID}."
            )
        return value

    @field_validator("daily_budget")
    @classmethod
    def _min_daily(cls, value: Decimal | None) -> Decimal | None:
        if value is None:
            return None
        value = value.quantize(Decimal("0.01"))
        if value < settings.MIN_DAILY_BUDGET:
            raise ValueError(f"Daily budget must be at least ${settings.MIN_DAILY_BUDGET}.")
        return value

    @model_validator(mode="after")
    def _price_for_format(self) -> "CampaignCreateRequest":
        if self.cpm_bid is None:
            self.cpm_bid = _cpm_bounds(self.format)[1]
        else:
            self.cpm_bid = check_cpm_for_format(self.format, self.cpm_bid)
        if not any(c.is_active for c in self.creatives):
            raise ValueError("At least one creative must be active.")
        return self


class CampaignUpdateRequest(RequestModel):
    """Partial update of the campaign itself (price, budget, targeting, state).

    The ad content lives on the creatives: see ``CreativeInput`` /
    ``CreativeUpdateRequest``. There is no moderation: changes apply at once.
    """

    name: str | None = Field(default=None, min_length=3, max_length=160)
    target_language: str | None = Field(default=None, alias="language")
    # Send "all" to clear the category (target every category).
    category: str | None = Field(default=None)
    total_budget: Decimal | None = Field(default=None, alias="budget")
    daily_budget: Decimal | None = Field(default=None, alias="dailyBudget")
    cpm_bid: Decimal | None = Field(default=None, alias="cpm")
    cpc_bid: Decimal | None = Field(default=None, alias="cpc")
    # Only 'paused' / 'active' / 'stopped' may be set by the advertiser.
    status: Literal["paused", "active", "stopped"] | None = None
    # Moves money from the advertiser's wallet into this campaign's isolated
    # balance (the "Top up" / "Recharger" button).
    add_budget: Decimal | None = Field(default=None, alias="addBudget", gt=0)

    _coerce_cpm = field_validator("cpm_bid", mode="before")(_decimal_from_number)
    _coerce_cpc = field_validator("cpc_bid", mode="before")(_decimal_from_number)
    _coerce_daily = field_validator("daily_budget", mode="before")(_decimal_from_number)
    _coerce_topup = field_validator("add_budget", mode="before")(_decimal_from_number)

    @field_validator("target_language")
    @classmethod
    def _known_language(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip().lower()
        if value not in AD_LANGUAGES:
            raise ValueError("Unsupported target language.")
        return value

    @field_validator("total_budget")
    @classmethod
    def _budget_not_negative(cls, value: Decimal | None) -> Decimal | None:
        if value is not None and value < 0:
            raise ValueError("Total budget cannot be negative.")
        return value

    @field_validator("add_budget")
    @classmethod
    def _min_topup(cls, value: Decimal | None) -> Decimal | None:
        if value is not None and value < settings.MIN_CAMPAIGN_TOPUP:
            raise ValueError(f"A top-up must be at least ${settings.MIN_CAMPAIGN_TOPUP}.")
        return value

    @field_validator("daily_budget")
    @classmethod
    def _min_daily(cls, value: Decimal | None) -> Decimal | None:
        if value is None:
            return None
        value = value.quantize(Decimal("0.01"))
        if value < settings.MIN_DAILY_BUDGET:
            raise ValueError(f"Daily budget must be at least ${settings.MIN_DAILY_BUDGET}.")
        return value

    @field_validator("cpc_bid")
    @classmethod
    def _cpc_range(cls, value: Decimal | None) -> Decimal | None:
        if value is None:
            return None
        value = value.quantize(Decimal("0.001"))
        if value < settings.MIN_CPC_BID or value > settings.MAX_CPC_BID:
            raise ValueError(
                f"CPC bid must be between ${settings.MIN_CPC_BID} and ${settings.MAX_CPC_BID}."
            )
        return value

    # The CPM floor depends on the campaign's format, which this request does
    # not carry: the router checks it with ``check_cpm_for_format``.
    # ``category`` is normalised by the router with ``_clean_category`` too
    # (so that "all" can be told apart from "not provided").


class GenerateCopyRequest(RequestModel):
    brief: str = Field(min_length=3, max_length=600)
    language: str = Field(default="en", max_length=8)
    tone: Literal["neutral", "punchy", "premium", "playful"] = "punchy"
    # MixRouter is the default provider; OpenRouter (GPT / Grok models) stays
    # available as an alternate the advertiser can pick from the wizard.
    provider: Literal["mixrouter", "openrouter"] = "mixrouter"


class EmojifyRequest(RequestModel):
    text: str = Field(min_length=1, max_length=900)
    provider: Literal["mixrouter", "openrouter"] = "mixrouter"


class ImageUploadRequest(RequestModel):
    content_type: str = Field(alias="contentType", max_length=64)


# --------------------------------------------------------------------------- #
# Responses
# --------------------------------------------------------------------------- #
class CreativeResponse(APIModel):
    id: str
    position: int
    title: str | None = None
    brandName: str | None = None
    ad_copy: str = Field(alias="copy", serialization_alias="copy")
    buttonLabel: str
    destinationUrl: str
    imageUrl: str | None = None
    aiGenerated: bool = False
    isActive: bool = True
    served: int = 0
    clicks: int = 0
    translationsGenerated: bool = False

    @computed_field  # type: ignore[prop-decorator]
    @property
    def ctr(self) -> float:
        return round(self.clicks / self.served * 100, 2) if self.served else 0.0


class CampaignResponse(APIModel):
    """Field names mirror the frontend's ``Campaign`` type in mock-data.ts."""

    id: str
    name: str
    language: str
    status: FrontendStatus
    format: FrontendFormat
    cpm: Decimal
    cpc: Decimal | None = None
    budget: Decimal
    spent: Decimal
    clicks: int
    impressions: int
    rejectionReason: str | None = None
    # NULL = every category.
    category: str | None = None
    creatives: list[CreativeResponse] = Field(default_factory=list)

    # Extra fields the detail view uses; harmless for the list view.
    # destinationUrl / buttonLabel / title / brandName / copy / imageUrl mirror
    # the first active creative (kept for older clients).
    dailyBudget: Decimal | None = None
    destinationUrl: str | None = None
    buttonLabel: str | None = None
    title: str | None = None
    brandName: str | None = None
    ad_copy: str | None = Field(default=None, alias="copy", serialization_alias="copy")
    imageUrl: str | None = None
    trackingId: str | None = None
    postsCount: int | None = None
    createdAt: datetime | None = None
    updatedAt: datetime | None = None
    approvedAt: datetime | None = None
    aiGenerated: bool = False

    @computed_field  # type: ignore[prop-decorator]
    @property
    def remaining(self) -> Decimal:
        return max(Decimal("0.00"), self.budget - self.spent)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def ctr(self) -> float:
        return round(self.clicks / self.impressions * 100, 2) if self.impressions else 0.0


class CampaignListResponse(APIModel):
    items: list[CampaignResponse]
    total: int


class AdvertiserStatsResponse(APIModel):
    """Matches ``advertiserSummary`` consumed by the traffic dashboard."""

    balance: Decimal
    activeBudget: Decimal
    totalImpressions: int
    impressionsMonth: int
    clicks30: int
    ctr: float
    spend: Decimal
    activeCampaigns: int = 0
    pendingCampaigns: int = 0
    daily: list[float] = Field(default_factory=list)
    isPremium: bool = False
    premiumExpiresAt: datetime | None = None
    premiumAutoRenew: bool = True
    premiumMonthlyPrice: Decimal = Decimal("9.99")
    series: list[dict] = Field(default_factory=list)


class GenerateCopyResponse(APIModel):
    ad_copy: str = Field(alias="copy", serialization_alias="copy")
    model_name: str = Field(alias="model", serialization_alias="model")
    tokens_used: int | None = None
    provider: str = "mixrouter"


class EmojifyResponse(APIModel):
    ad_copy: str = Field(alias="copy", serialization_alias="copy")
    provider: str = "mixrouter"


class TranslationItem(APIModel):
    lang_code: str
    translated_text: str
    translated_button_label: str | None = None


class CampaignTranslationsResponse(APIModel):
    campaign_id: uuid.UUID
    source_language: str
    generated: bool
    translations: list[TranslationItem]


class RecentPlacementItem(APIModel):
    """One channel this campaign's ad was recently posted into."""

    channelName: str
    channelLogo: str | None = None
    views: int = 0
    placementId: str
    isPrivate: bool = False
    live: bool = False
    channelLink: str | None = None
    postLink: str | None = None
    postedAt: datetime


class RecentPlacementsResponse(APIModel):
    items: list[RecentPlacementItem]
    total: int = 0
    page: int = 1
    pageSize: int = 10
