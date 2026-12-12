export type Mode = "advertiser" | "publisher";
export type User = {
  id: string;
  displayName: string;
  email: string | null;
  emailVerified: boolean;
  telegramUsername: string | null;
  avatarUrl: string | null;
  activeMode: Mode;
  plan: "free" | "premium";
  referralCode: string;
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
  text: string;
  imageUrl: string | null;
  buttonLabel: string;
  active: boolean;
  impressions: number;
  clicks: number;
};
export type CampaignFormat = "channel" | "interstitial";
export type CampaignStatus = "active" | "paused" | "stopped";
export type Campaign = {
  id: string;
  name: string;
  format: CampaignFormat;
  status: CampaignStatus;
  destinationUrl: string;
  languages: string[];
  categories: string[];
  cpm: number;
  cpc: number;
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
export type Stats = { impressions7d: number; clicks7d: number; spent7d: number; earned7d: number };
export type Referrals = { code: string; count: number; earned: number; ratePercent: number };
