"""Application configuration.

Non-sensitive settings (business rules, public URLs, feature flags) have
sensible defaults below and do not need to be set in the environment.
Secrets and account-specific credentials (database, Telegram, wallets,
third-party API keys) default to empty and must be set through the
environment. See `.env.example` for the exact list still required.
"""

from __future__ import annotations

from decimal import Decimal
from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

Network = Literal["ton", "trc20", "bnb"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # ------------------------------------------------------------------ #
    # Runtime
    # ------------------------------------------------------------------ #
    ENVIRONMENT: Literal["development", "staging", "production"] = "production"
    DEBUG: bool = False
    APP_VERSION: str = "1.0.0"
    LOG_LEVEL: str = "INFO"
    ENABLE_API_DOCS: bool = True
    API_BASE_URL: str = "https://api.adskinz.me"
    PUBLIC_BASE_URL: str = "https://adskinz.me"
    # Dedicated short-link host for /+{tracking_id} redirects. Must point at
    # this API (a CNAME on the domain provider + a custom domain on Koyeb),
    # never at the frontend, which has no route for it.
    TRACKING_BASE_URL: str = "https://tr.adskinz.me"
    CORS_ORIGINS: str = "https://adskinz.me,https://www.adskinz.me,https://kingcey.adskinz.me,https://partner.adskinz.me,https://publisher.adskinz.me,https://docs.adskinz.me,https://pay.adskinz.me"
    CORS_ORIGIN_REGEX: str = ""
    # Comma-separated Host header allowlist. Empty disables the check, which is
    # the right default behind a platform proxy that already filters hosts.
    ALLOWED_HOSTS: str = ""

    # ------------------------------------------------------------------ #
    # Mini App SDK
    # ------------------------------------------------------------------ #
    SDK_SERVE_RATE_LIMIT: int = 600
    SDK_SERVE_RATE_WINDOW: int = 60
    SDK_CREATIVE_TTL: int = 30
    TRACKING_LINK_TTL_DAYS: int = 30
    # A click costs this multiple of one impression at the campaign's CPM.
    CLICK_PRICE_MULTIPLIER: Decimal = Decimal("4")

    # ------------------------------------------------------------------ #
    # Database
    # ------------------------------------------------------------------ #
    DATABASE_URL: str = ""  # à définir dans les variables d'environnement
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_POOL_RECYCLE: int = 1800
    DB_ECHO: bool = False
    
    # ── Relais de dépôts JessiKaPay ──
    JKPAY_RELAY_SECRET: str = ""  # à définir dans les variables d'environnement
    JKPAY_BACKEND_URL: str = "https://preferred-antonia-youtub-c1a62de8.koyeb.app"           # URL publique de jessicapay-backend (ex: API_BASE_URL de JessiKaPay)
    PUBLIC_API_BASE_URL: str = "https://api.adskinz.me"         # URL publique de adskinz-backend lui-même (avec https://)
    MONEYFUSION_RELAY_API_URL: str = "https://pay.moneyfusion.net/Adskinz/b65280b02d9e160d/pay/"   # = MONEYFUSION_API_URL de jessicapay-backend/app/config.py
    ADMIN_RECONCILE_SECRET: str = ""  # à définir dans les variables d'environnement



    # ------------------------------------------------------------------ #
    # Redis — cache, distributed locks, rate limiting, fraud dedup
    # ------------------------------------------------------------------ #
    REDIS_URL: str = ""  # à définir dans les variables d'environnement
    REDIS_ENABLED: bool = False  # passe à True une fois REDIS_URL renseigné
    REDIS_NAMESPACE: str = "adskinz"
    # TTL (seconds) for the ad-selection cache used by /sdk/serve
    AD_SELECTION_CACHE_TTL: int = 20
    # TTL for the campaign spend counters mirrored in Redis before flush to PG
    SPEND_BUFFER_FLUSH_SECONDS: int = 30
    # How long a distributed lock is held before it auto-expires
    LOCK_TIMEOUT_SECONDS: int = 10

    # ------------------------------------------------------------------ #
    # Security / auth
    # ------------------------------------------------------------------ #
    JWT_SECRET: str = ""  # à définir dans les variables d'environnement
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_TTL_DAYS: int = 7
    REFRESH_TOKEN_TTL_DAYS: int = 30
    ADMIN_PARTIAL_TOKEN_TTL_SECONDS: int = 300  # token between /login and /totp
    ADMIN_SESSION_TTL_HOURS: int = 2
    IP_HASH_SALT: str = ""  # à définir dans les variables d'environnement
    TOTP_ISSUER: str = "AdsKinz"

    # Rate limits (requests per window, window in seconds)
    RATE_LIMIT_LOGIN: int = 10
    RATE_LIMIT_LOGIN_WINDOW: int = 300
    RATE_LIMIT_SERVE: int = 600
    RATE_LIMIT_SERVE_WINDOW: int = 60
    RATE_LIMIT_GENERATE: int = 20
    RATE_LIMIT_GENERATE_WINDOW: int = 3600

    # ------------------------------------------------------------------ #
    # Telegram
    # ------------------------------------------------------------------ #
    BOT_TOKEN: str = ""  # à définir dans les variables d'environnement
    BOT_USERNAME: str = "AdsKinzBot"
    # Session MTProto régénérée obligatoirement (l'ancienne a fuité dans un dépôt
    # public) : ces trois valeurs ne sont plus codées en dur, à définir dans les
    # variables d'environnement avant de passer ENABLE_MTPROTO à true.
    MTPROTO_API_ID: int = 0  # à définir dans les variables d'environnement
    MTPROTO_API_HASH: str = ""  # à définir dans les variables d'environnement
    MTPROTO_SESSION_STRING: str = ""  # à définir dans les variables d'environnement
    ENABLE_BOT: bool = True  # passe à True une fois BOT_TOKEN renseigné
    ENABLE_MTPROTO: bool = False  # passe à True une fois la session régénérée et renseignée
    ENABLE_SCHEDULER: bool = True  # passe à True une fois bot/Redis opérationnels

# ------------------------------------------------------------------ #
    # OpenRouter (ad copy generation + translations)
    # ------------------------------------------------------------------ #
    OPENAI_API_KEY: str = ""
    AI_OWNER_EMAILS: str = "abdoulmadjidkingceymarkouma@gmail.com"  # essais sans les 10 $
    OPENAI_TEXT_MODEL: str = "gpt-6-luna"
    AI_MONTHLY_BUDGET_USD: Decimal = Decimal("5")  # plafond de dépense de toute la plateforme
    OPENROUTER_API_KEY: str = ""  # à définir dans les variables d'environnement
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    OPENROUTER_MODEL: str = "anthropic/claude-haiku-4.5"
    OPENROUTER_TIMEOUT_SECONDS: float = 30.0
    # OpenRouter asks integrators to send these two so usage shows up
    # attributed to the app in their dashboard; purely informational.
    OPENROUTER_SITE_URL: str = "https://adskinz.me"
    OPENROUTER_SITE_NAME: str = "AdsKinz"

    # ------------------------------------------------------------------ #
    # MixRouter (default AI ad-copy provider). OpenRouter above stays as
    # the alternate provider (GPT / Grok models) the advertiser can switch
    # to from the wizard, and as the automatic fallback if MixRouter fails.
    # NOTE: MixRouter's endpoint path/model naming could not be verified
    # against public docs at the time this was wired up — if their API
    # differs from the OpenAI-compatible /chat/completions shape assumed
    # here, only MIXROUTER_BASE_URL / MIXROUTER_MODEL need to change.
    # ------------------------------------------------------------------ #
    MIXROUTER_API_KEY: str = ""
    MIXROUTER_BASE_URL: str = "https://api.mixrouter.ai/v1"
    MIXROUTER_MODEL: str = "gpt-4o-mini"
    MIXROUTER_TIMEOUT_SECONDS: float = 30.0
    # Hard global cap on AI-generated ad copy (advertiser's own typed HTML
    # copy is still bounded separately by AD_TEXT_MAX_LENGTH in schemas).
    AD_TEXT_AI_MAX_CHARS: int = 399

    # Publisher premium tier (poster/creative generation once an AI image
    # provider is picked — not wired up yet, only the subscription itself).
    PREMIUM_MONTHLY_PRICE_USD: Decimal = Decimal("9.99")
    PREMIUM_PERIOD_DAYS: int = 30

    # Referral program
    REFERRAL_PUBLISHER_RATE: Decimal = Decimal("0.03")  # 3% of a referred publisher's earnings
    REFERRAL_ADVERTISER_RATE: Decimal = Decimal("0.05")  # 5% of a referred advertiser's deposits

    # ------------------------------------------------------------------ #
    # Wallets — WATCH-ONLY deposit derivation (xpub) + sweep signing (xprv).
    # ------------------------------------------------------------------ #
    # Extended public keys used to derive advertiser deposit addresses.
    XPUB_TRC20: str = "xpub6C9utaHAJHwnoCDD1HV2j8sGpif8nrwf3T2XcZUE76Rn7bHVrhurCUGAp6gT3qWdJB6zAWiv3jUoLe4J8F5FxTPMqDGBPzRwHZiuWoaD2Qa"
    XPUB_BEP20: str = ""
    # Extended private key for BEP20 deposit addresses. Required to sign the
    # automatic sweep of USDT from derived addresses to the treasury.
    ACCOUNT_XPRV: str = ""  # à définir dans les variables d'environnement
    # Hot wallet that funds derived addresses with BNB for gas. Must hold BNB. #AdsKinz Gas Wallet Tonkeeper
    BSC_GAS_WALLET_PRIVATE_KEY: str = ""  # à définir dans les variables d'environnement
    # Main treasury address that receives swept USDT on BNB Smart Chain.
    BSC_TREASURY_ADDRESS: str = "0x7D4C4a0398eac6a796eC71C658278a8F20e182FF"
    # RPC endpoint for BNB Smart Chain.
    BSC_RPC_URL: str = "https://bsc-dataseed.binance.org/"
    # Minimum native BNB balance (in BNB) a derived address must keep after the
    # gas top-up. Anything above this is sent back to the gas wallet.
    BSC_GAS_DUST_BNB: Decimal = Decimal("0.0001")
    # Estimated gas limit for a BEP20 transfer. Used to compute the BNB top-up.
    BSC_TRANSFER_GAS_LIMIT: int = 100_000
    # Wallet 2 (payouts) — separate key, only used for withdrawal disbursement.
    WALLET_2_PRIVATE_KEY: str = ""  # mnémonique TON (24 mots) — à définir dans les variables d'environnement
    WALLET_2_ADDRESS: str = "UQBXWGv8ni_K5RdVt8pkBjdxAuq4hHSMWVocLs-JDYSbpuv6"
    WALLET_2_BEP20_PRIVATE_KEY: str = ""  # clé privée EVM (hex) séparée, pour les retraits BEP20 — à définir
    ENABLE_AUTO_PAYOUT: bool = False  # passe à True une fois les clés de wallet renseignées
    # Whether automatic BEP20 sweeps are enabled. Disable to keep deposits
    # watch-only even when ACCOUNT_XPRV is configured.
    ENABLE_BEP20_SWEEP: bool = False  # passe à True une fois ACCOUNT_XPRV renseigné

    TRONGRID_API_KEY: str = ""  # à définir dans les variables d'environnement
    TRONGRID_BASE_URL: str = "https://api.trongrid.io"
    # Deprecated: Etherscan V2 no longer offers free-tier access to BNB Smart
    # Chain. Kept only for reference — deposits.py and sweep.py now read
    # BNB Smart Chain data through MEGANODE_BSC_RPC_URL below instead.
    BSCSCAN_API_KEY: str = ""  # à définir dans les variables d'environnement
    BSCSCAN_BASE_URL: str = "https://api.etherscan.io/v2/api"
    BSC_CHAIN_ID: int = 56
    # BSCTrace (via NodeReal's MegaNode) — free-tier BNB Smart Chain provider
    # used for block height, BEP20 balance and transfer-history lookups.
    MEGANODE_API_KEY: str = ""  # à définir dans les variables d'environnement
    MEGANODE_BSC_RPC_URL: str = ""  # à définir dans les variables d'environnement
    # Ethereum (USDT ERC20) through MegaNode; same 0x addresses as BEP20.
    MEGANODE_ETH_RPC_URL: str = ""
    USDT_ETH_CONTRACT: str = "0xdAC17F958D2ee523a2206206994597C13D831ec7"
    DEPOSIT_MIN_CONFIRMATIONS_ETH: int = 12
    ETH_DEPOSIT_FEE_USDT: Decimal = Decimal("1.80")
    ETH_MIN_DEPOSIT_USDT: Decimal = Decimal("3.00")
    ENABLE_ETH_SWEEP: bool = False
    ETH_GAS_WALLET_PRIVATE_KEY: str = ""
    ETH_TREASURY_ADDRESS: str = ""
    ETH_MAX_GAS_GWEI: int = 20
    # Where the startup report is sent by MTProto: "me" or "@username".
    WEBHOOK_REPORT_CHAT: str = "me"
    TONCENTER_API_KEY: str = ""  # à définir dans les variables d'environnement
    TONCENTER_BASE_URL: str = "https://toncenter.com/api/v2"
    TONAPI_API_KEY: str = ""  # à définir dans les variables d'environnement
    TONAPI_BASE_URL: str = "https://tonapi.io"
    TONCENTER_V3_URL: str = "https://toncenter.com/api/v3"
    TONCENTER_WEBHOOKS_URL: str = "https://toncenter.com/api/webhooks/v1/subscriptions"

    # Paymento: USDC ETH, USDT ETH, USDT SOL, BTC. Keys: Koyeb variables only.
    PAYMENTO_API_KEY: str = ""
    PAYMENTO_SECRET_KEY: str = ""
    PAYMENTO_BASE_URL: str = "https://api.paymento.io/v1"
    PAYMENTO_MIN_DEPOSIT_USD: Decimal = Decimal("1.00")
    TONAPI_WEBHOOK_RT_URL: str = "https://rt.tonapi.io"
    # Populated once by scripts/setup_ton_webhook.py — identifies which
    # webhook the TON hot wallet is subscribed under, so re-running the
    # setup script is a no-op instead of creating duplicates.
    TON_WEBHOOK_ID: str = ""
    # Shared secret appended as ?token=... on our own webhook URL. TonAPI
    # does not sign its webhook calls, so this is our only way to reject
    # requests that don't actually come from TonAPI.
    TON_WEBHOOK_TOKEN: str = ""  # à définir dans les variables d'environnement
    
    TON_DEPOSIT_ADDRESS: str = "UQCnV7ridLgpX5ijC9nUezc5Xj9aqz5qvdpLuycpVLAIwe7d"

    USDT_TRC20_CONTRACT: str = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"
    USDT_BEP20_CONTRACT: str = "0x55d398326f99059fF775485246999027B3197955"
    USDT_TON_JETTON_MASTER: str = "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs"

    DEPOSIT_MIN_CONFIRMATIONS_TRC20: int = 19
    DEPOSIT_MIN_CONFIRMATIONS_BEP20: int = 12
    DEPOSIT_MIN_CONFIRMATIONS_TON: int = 1
    DEPOSIT_MIN_CONFIRMATIONS_BTC: int = 2

    # --- Bitcoin deposits (off until an xpub is configured and the flag is on) ---
    ENABLE_BTC_DEPOSITS: bool = False
    # Account-level extended PUBLIC key. A BIP84 ``zpub`` gives bech32 (bc1q…)
    # addresses (BTC_ADDRESS_TYPE=p2wpkh); a plain ``xpub`` gives legacy ones
    # (BTC_ADDRESS_TYPE=p2pkh). Never put a private key here.
    XPUB_BTC: str = ""
    BTC_ADDRESS_TYPE: str = "p2wpkh"
    ENABLE_BTC_SWEEP: bool = False
    ACCOUNT_XPRV_BTC: str = ""  # zprv of the same account as XPUB_BTC
    BTC_TREASURY_ADDRESS: str = ""  # an address outside that account
    BTC_SWEEP_MIN_USD: Decimal = Decimal("20.00")
    BTC_MAX_FEE_RATE: int = 30  # sat/vB
    BTC_EXPLORER_BASE_URL: str = "https://mempool.space/api"
    BTC_PRICE_URL: str = "https://api.coinbase.com/v2/prices/BTC-USD/spot"
    BTC_MIN_DEPOSIT_USD: Decimal = Decimal("10.00")

    # --- Telegram Login Widget (bot @adskinz2bot; token comes from the env) ---
    TELEGRAM_LOGIN_BOT_TOKEN: str = ""  # à définir dans les variables d'environnement
    TELEGRAM_LOGIN_BOT_USERNAME: str = "adskinz2bot"
    TELEGRAM_LOGIN_MAX_AGE_SECONDS: int = 86_400

    # --- Mobile Money (MoneyFusion) : dépôts des annonceurs ---
    MONEYFUSION_PAYIN_URL: str = "https://pay.moneyfusion.net/Adskinz/b65280b02d9e160d/pay/"
    MOMO_MIN_DEPOSIT_FCFA: int = 620
    MOMO_MAX_DEPOSIT_FCFA: int = 1_000_000
    MOMO_DEPOSIT_FEE_RATE: Decimal = Decimal("0.03")  # ajoutés au montant payé
    # Monnaie locale pour 1 $ (hors FCFA). À ajuster selon les taux du marché.
    LOCAL_DEPOSIT_RATES: dict[str, int] = {"GHS": 13, "KES": 141, "GNF": 9600, "CDF": 2500}
    LOCAL_WITHDRAW_RATES: dict[str, int] = {"GHS": 11, "KES": 116, "GNF": 7900, "CDF": 2050}

    # --- Wallet: FCFA conversion (Exchange step) ---
    FCFA_PER_USDT_DEPOSIT: int = 620  # Mobile Money deposits are credited at this rate
    FCFA_PER_USDT_WITHDRAW: int = 510  # earned USD -> FCFA (Exchange) and Mobile Money payouts
    MIN_EXCHANGE_USD: Decimal = Decimal("5.00")
    # Both stay off until Mobile Money (MoneyFusion) payouts exist, so nobody
    # converts into a balance they cannot withdraw yet.
    ENABLE_EXCHANGE: bool = False
    ENABLE_MOBILE_MONEY: bool = False

    # ------------------------------------------------------------------ #
    # Email (Resend)
    # ------------------------------------------------------------------ #
    RESEND_API_KEY: str = ""  # à définir dans les variables d'environnement
    # mail.adskinz.me is verified in the Resend dashboard, so sends go out
    # from our own domain instead of Resend's shared testing address.
    EMAIL_FROM: str = "AdsKinz <no-reply@mail.adskinz.me>"
    ADMIN_ALERT_EMAIL: str = "abdoulmadjidkingceymarkouma@gmail.com"
    ENABLE_EMAIL: bool = True  # passe à True une fois RESEND_API_KEY renseigné
    # Internal console sign-in: click "Ask code" -> an 8-digit one-time code
    # is emailed here via Resend. Submitting that code together with this
    # fixed password (never sent to the frontend, compared server-side only)
    # opens the session. Replaces the old TOTP-based two-step login.
    ADMIN_LOGIN_EMAIL: str = "markoumaabdoulmadjidv@gmail.com"
    ADMIN_LOGIN_PASSWORD: str = ""  # à définir dans les variables d'environnement
    ADMIN_LOGIN_CODE_TTL_SECONDS: int = 600

    # ------------------------------------------------------------------ #
    # Business rules — single source of truth, enforced server-side
    # ------------------------------------------------------------------ #
    MIN_CAMPAIGN_BUDGET: Decimal = Decimal("0.00")
    # Minimum amount for a top-up on an *existing* campaign (separate from
    # MIN_CAMPAIGN_BUDGET, which only gates the initial budget when a
    # campaign is first created). Set to match the frontend's existing
    # top-up form (MIN_BUDGET in traffic.campaigns.$id.tsx) — change both
    # together if you want a different top-up minimum.
    MIN_CAMPAIGN_TOPUP: Decimal = Decimal("3.00")
    # Per-campaign remaining-budget alert (distinct from LOW_BALANCE_ALERT_RATIO,
    # which watches the advertiser's overall wallet balance).
    CAMPAIGN_LOW_BALANCE_THRESHOLD: Decimal = Decimal("5.00")
    MIN_CPM_BID: Decimal = Decimal("0.50")  # plancher global
    MIN_CPM_BID_POST: Decimal = Decimal("0.50")
    MIN_CPM_BID_INTERSTITIAL: Decimal = Decimal("0.80")
    DEFAULT_CPM_BID_POST: Decimal = Decimal("0.50")
    DEFAULT_CPM_BID_INTERSTITIAL: Decimal = Decimal("0.80")
    MAX_CPM_BID: Decimal = Decimal("10.00")
    MIN_DAILY_BUDGET: Decimal = Decimal("1.80")
    MAX_CREATIVES_PER_CAMPAIGN: int = 6
    MIN_CPC_BID: Decimal = Decimal("0.010")
    MAX_CPC_BID: Decimal = Decimal("1.00")
    DEFAULT_CPC_BID: Decimal = Decimal("0.013")
    MIN_WITHDRAWAL: Decimal = Decimal("10.00")
    MIN_CHANNEL_SUBSCRIBERS: int = 200
    MIN_CHANNEL_NAME_LENGTH: int = 5
    MAX_ADS_PER_DAY: int = 3
    # Ads per day allowed while a channel is in its trust window
    TRUST_WINDOW_MAX_ADS_PER_DAY: int = 1
    TRUST_WINDOW_HOURS: int = 72
    # How long a channel can sit approved-but-not-started before the
    # publisher gets a one-time reminder email.
    UNSTARTED_CHANNEL_REMINDER_HOURS: int = 24
    # Delay after the first channel approval before a payout may be requested
    WITHDRAWAL_COOLDOWN_HOURS: int = 48
    POST_LIFETIME_HOURS: int = 24
    PLATFORM_COMMISSION_RATE: Decimal = Decimal("0.30")  # part plateforme ; l'éditeur garde 70 %
    TRC20_DEPOSIT_FEE_USDT: Decimal = Decimal("1.80")
    ACCOUNT_XPRV_TRC20: str = ""  # à définir dans les variables d'environnement
    TRC_GAS_WALLET_PRIVATE_KEY: str = ""  # à définir dans les variables d'environnement
    TRC_TREASURY_ADDRESS: str = "TGuwVYkbp4GEG85cmHFc3FtpHRTfHcnBRh"
    TRC20_GAS_MIN_TRX: Decimal = Decimal("15")
    TRC20_GAS_TOPUP_TRX: Decimal = Decimal("20")
    TRC20_GAS_DUST_TRX: Decimal = Decimal("1")
    TRC20_TRANSFER_FEE_LIMIT_SUN: int = 100_000_000
    ENABLE_TRC20_SWEEP: bool = False  # passe à True une fois ACCOUNT_XPRV_TRC20 renseigné

    # ------------------------------------------------------------------ #
    # Object storage (Cloudflare R2) — campaign creative images.
    # ------------------------------------------------------------------ #
    R2_ACCOUNT_ID: str = "1e68858e21eacf86a2e5ca58ac17efab"
    R2_ACCESS_KEY_ID: str = ""  # à définir dans les variables d'environnement
    R2_SECRET_ACCESS_KEY: str = ""  # à définir dans les variables d'environnement
    R2_BUCKET: str = "adskinz"
    # Public base URL for the bucket (R2 public bucket URL, or a custom
    # domain fronting it). Files are served from here, never through the API.
    R2_PUBLIC_BASE_URL: str = "https://pub-1620d70927624116a96afc158072fde9.r2.dev"
    R2_UPLOAD_URL_EXPIRY_SECONDS: int = 300
    R2_MAX_UPLOAD_BYTES: int = 5 * 1024 * 1024
    LOW_BALANCE_ALERT_RATIO: Decimal = Decimal("0.10")
    # Même valeur que le secret PROXY_SECRET du Worker adskinz-proxy.
    PROXY_SHARED_SECRET: str = ""
    # Canal privé où les publications riches sont testées puis effacées.
    RICH_CHECK_CHAT_ID: int | None = None
    FRAUD_SCORE_BILLING_THRESHOLD: Decimal = Decimal("0.70")
    SUPPORTED_TRANSLATION_LANGS: str = "en,fr,ru,zh"
    TRANSLATION_CONCURRENCY: int = 4
    TRANSLATION_HTTP_TIMEOUT_SECONDS: float = 20.0
    TRANSLATION_REVIEW_TIMEOUT_SECONDS: float = 30.0
    TRANSLATION_AI_REVIEW: bool = True
    DEFAULT_WITHDRAWAL_MEMO: str = " Adsversite with AdsKinz"

    # ------------------------------------------------------------------ #
    # Job intervals (minutes unless stated)
    # ------------------------------------------------------------------ #
    JOB_AUTO_DELETE_MINUTES: int = 5
    JOB_VIEWS_POLLING_MINUTES: int = 15
    JOB_DEPOSIT_WATCHER_MINUTES: int = 2
    JOB_TRUST_EXPIRY_MINUTES: int = 60
    JOB_BOT_ADMIN_CHECK_HOURS: int = 24
    JOB_LOW_BALANCE_MINUTES: int = 60
    JOB_BUDGET_ALLOCATION_MINUTES: int = 10
    JOB_POST_DISPATCH_MINUTES: int = 5
    JOB_SPEND_FLUSH_MINUTES: int = 1

    # ------------------------------------------------------------------ #
    # Derived helpers
    # ------------------------------------------------------------------ #
    @field_validator("DATABASE_URL")
    @classmethod
    def _normalise_db_url(cls, value: str) -> str:
        """Accept plain postgres:// URLs (Neon default) and upgrade the driver."""
        if value.startswith("postgres://"):
            value = value.replace("postgres://", "postgresql://", 1)
        if value.startswith("postgresql://"):
            value = value.replace("postgresql://", "postgresql+asyncpg://", 1)
        # asyncpg rejects libpq-style sslmode; translate it to its own kwarg.
        if "sslmode=" in value:
            value = value.replace("sslmode=require", "ssl=require")
            value = value.replace("sslmode=prefer", "ssl=prefer")
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    # Alias kept because the application factory reads ``cors_origins``.
    @property
    def cors_origins(self) -> list[str]:
        return self.cors_origin_list

    @property
    def allowed_hosts_list(self) -> list[str]:
        return [h.strip() for h in self.ALLOWED_HOSTS.split(",") if h.strip()]

    @property
    def translation_langs(self) -> list[str]:
        return [c.strip() for c in self.SUPPORTED_TRANSLATION_LANGS.split(",") if c.strip()]

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"

    def tracking_link(self, tracking_id: object) -> str:
        return f"{self.TRACKING_BASE_URL.rstrip('/')}/+{tracking_id}"

    def ns(self, *parts: str) -> str:
        """Build a namespaced Redis key."""
        return ":".join([self.REDIS_NAMESPACE, *parts])


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
