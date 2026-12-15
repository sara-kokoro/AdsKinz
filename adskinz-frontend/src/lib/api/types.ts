export type Mode = "advertiser" | "publisher";
/** Réponse brute de GET/PATCH /auth/me : un endpoint "auth", donc en snake_case,
 * sans conversion automatique. Le reste de l'app ne lit jamais ce type
 * directement : voir `User` ci-dessous et `toUser()` dans endpoints.ts. */
export type RawUserProfile = {
  id: string;
  email: string | null;
  email_verified: boolean;
  has_password: boolean;
  telegram_linked: boolean;
  telegram_username: string | null;
  role: Mode;
  active_mode: Mode | null;
  display_name: string | null;
  country: string | null;
  balance: number;
  created_at: string | null;
};
/** Forme adaptée pour les composants : camelCase, avec des valeurs par
 * défaut pour ce que /auth/me ne fournit pas (le statut Premium vit sur
 * AdvertiserStats.isPremium, le code de parrainage sur /advertiser|publisher/referrals). */
export type User = {
  id: string;
  displayName: string;
  email: string | null;
  emailVerified: boolean;
  telegramUsername: string | null;
  avatarUrl: string | null;
  activeMode: Mode;
  hasPassword: boolean;
};
export type AuthTokens = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: "bearer";
  role: Mode | null;
  is_new?: boolean;
};
export type Wallet = {
  deposited: number;
  earned: number;
  held: number;
  total: number;
  withdrawable: number;
  campaignsBudget: number;
  lifetimeSpend: number;
  lifetimeEarnings: number;
  fcfa: number;
  lowBalance: boolean;
  lowBalanceThreshold: number;
  minWithdrawalUsd: number;
  minExchangeUsd: number;
  exchangeEnabled: boolean;
  mobileMoneyEnabled: boolean;
  btcEnabled: boolean;
  rates: { depositFcfaPerUsdt: number; withdrawFcfaPerUsdt: number; updatedAt: string | null };
};
export type LedgerEntry = {
  id: string;
  type: string;
  wallet: "deposited" | "earned" | "fcfa";
  amount: number;
  amountFcfa: number | null;
  balanceAfter: number | null;
  description: string | null;
  createdAt: string | null;
};
export type LedgerList = { items: LedgerEntry[]; total: number };
export type Creative = {
  id: string;
  copy: string;
  title: string | null;
  brandName: string | null;
  destinationUrl: string;
  imageUrl: string | null;
  buttonLabel: string;
  isActive: boolean;
  aiGenerated: boolean;
  served: number;
  clicks: number;
  ctr: number;
};
/** Le formulaire parle "channel"/"interstitial" ; le backend tolère les deux
 * en entrée (FrontendFormat) mais peut aussi répondre native_post en sortie. */
export type CampaignFormat = "channel" | "interstitial" | "native_post" | "pop_interstitial";
export type CampaignStatus = "active" | "paused" | "paused_insufficient_balance" | "stopped" | "pending_review" | "rejected";
export type Campaign = {
  id: string;
  name: string;
  format: CampaignFormat;
  status: CampaignStatus;
  // Une seule langue, une seule catégorie (ou aucune = toutes) : jamais un tableau.
  language: string;
  category: string | null;
  rejectionReason: string | null;
  destinationUrl: string | null;
  cpm: number;
  cpc: number | null;
  budget: number;
  spent: number;
  impressions: number;
  clicks: number;
  creatives: Creative[];
  createdAt: string;
};
export type ChannelStatus =
  | "pending_moderation"
  | "approved_not_started"
  | "building_trust"
  | "active"
  | "paused"
  | "suspended"
  | "rejected";
export type Channel = {
  id: string;
  title: string;
  publicLink: string;
  language: string;
  category: string;
  subscribers: number;
  adsPerDay: number;
  status: ChannelStatus;
  suspendReason: "bot_not_admin" | "below_min_subscribers" | null;
  trustEndsAt: string | null;
  earned: number;
  views: number;
  createdAt: string;
};
export type ChannelStats = { days: { date: string; views: number; earned: number }[] };
export type MiniApp = {
  id: string;
  name: string;
  url: string;
  sdkKey: string;
  status: "active" | "pending_moderation" | "paused";
  impressions: number;
  earned: number;
  createdAt: string;
};
export type Deposit = {
  id: string;
  network: string;
  networkLabel: string;
  amount: number | null;
  grossAmount: number | null;
  fee: number;
  status: "awaiting_confirmation" | "confirmed";
  txHash: string | null;
  address: string | null;
  memo: string | null;
  createdAt: string | null;
  confirmedAt: string | null;
};
export type DepositList = { items: Deposit[]; total: number; balance: number };
export type CampaignList = { items: Campaign[]; total: number };
export type ChannelList = { items: Channel[]; total: number };
export type MiniAppList = { items: MiniApp[]; total: number };
export type Withdrawal = {
  id: string;
  amount: number;
  address: string;
  memo: string | null;
  method: string;
  status: "pending" | "approved" | "paid" | "rejected";
  rejectionReason: string | null;
  txHash: string | null;
  requestedAt: string | null;
  paidAt: string | null;
};
export type WithdrawalList = {
  items: Withdrawal[];
  total: number;
  availableBalance: number;
  heldBalance: number;
  minimum: number;
  eligible: boolean;
};
/** Réponse de GET /billing/deposit-address : le backend répond ici en snake_case, pas en camelCase. */
export type DepositAddress = {
  network: string;
  asset: "USDT" | "BTC";
  label: string;
  address: string;
  memo: string | null;
  memo_required: boolean;
  qr_payload: string;
  min_deposit: number;
  fee_usdt: number;
  fee_note: string | null;
  confirmations_required: number;
  warning: string;
};
export type ExchangeQuote = { rate: number; feePercent: number; usd: number; fcfa: number };
export type Notification = { id: string; title: string; body: string; read: boolean; createdAt: string };
export type AdvertiserStats = {
  balance: number;
  activeBudget: number;
  totalImpressions: number;
  impressionsMonth: number;
  clicks30: number;
  ctr: number;
  spend: number;
  activeCampaigns: number;
  pendingCampaigns: number;
  daily: number[];
  isPremium: boolean;
  premiumExpiresAt: string | null;
  premiumAutoRenew: boolean;
  premiumMonthlyPrice: number;
};
export type PublisherStats = {
  availableBalance: number;
  heldBalance: number;
  lifetimeEarnings: number;
  impressions30: number;
  clicks30: number;
  activeChannels: number;
  activeMiniApps: number;
  daily: number[];
};
export type Referrals = { code: string; link: string; referredCount: number; totalEarned: number; commissionRate: number };
