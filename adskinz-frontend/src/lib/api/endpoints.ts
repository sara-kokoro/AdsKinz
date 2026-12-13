import { ApiError, API_BASE, apiFetch } from "./client";
import { mocks } from "./mocks";
import type {
  AuthTokens, Campaign, CampaignList, Channel, ChannelList, ChannelStats, Creative, DepositAddress,
  DepositList, ExchangeQuote, LedgerList, MiniApp, MiniAppList, Mode, Notification, RawUserProfile,
  AdvertiserStats, PublisherStats, Referrals, User, Wallet, WithdrawalList,
} from "./types";

// GET/PATCH /auth/me répond en snake_case (comme tout endpoint auth/billing) :
// cette fonction est le seul endroit qui connaît cette forme brute.
function toUser(r: RawUserProfile): User {
  return {
    id: r.id,
    displayName: r.display_name ?? r.telegram_username ?? r.email ?? "Toi",
    email: r.email,
    emailVerified: r.email_verified,
    telegramUsername: r.telegram_username,
    avatarUrl: null, // /auth/me ne fournit pas de photo de profil pour l'instant
    activeMode: r.active_mode ?? r.role,
    hasPassword: r.has_password,
  };
}

type Module = "auth" | "account" | "telegram" | "wallet" | "mobilemoney" | "exchange" | "campaigns" | "channels" | "miniapps" | "billing" | "referrals";

const RAW = String(import.meta.env["VITE_USE_MOCKS"] ?? "");
/** Mocks are on when VITE_USE_MOCKS=true, when the module is listed, or when no API URL is configured. */
export function useMocks(m: Module): boolean {
  if (!API_BASE) return true;
  if (RAW === "true") return true;
  if (RAW === "false" || RAW === "") return false;
  return RAW.split(",").map((s) => s.trim()).includes(m);
}
export const anyMocks = () => !API_BASE || RAW === "true" || (RAW !== "false" && RAW !== "");

const m = useMocks;

export const api = {
  auth: {
    register: (b: { email: string; password: string; password_confirm: string; display_name: string; role: Mode; referral_code?: string }) =>
      m("auth") ? mocks.register(b) : apiFetch<{ email: string }>("/auth/register", { method: "POST", json: b, auth: false }),
    verifyEmail: (b: { email: string; code: string }) =>
      m("auth") ? mocks.verifyEmail(b) : apiFetch<AuthTokens>("/auth/verify-email", { method: "POST", json: b, auth: false }),
    resendCode: (b: { email: string }) =>
      m("auth") ? mocks.resendCode() : apiFetch<unknown>("/auth/resend-verification", { method: "POST", json: b, auth: false }),
    login: (b: { email: string; password: string }) =>
      m("auth") ? mocks.login(b) : apiFetch<AuthTokens>("/auth/login", { method: "POST", json: b, auth: false }),
    telegram: (b: Record<string, string | number>) =>
      m("telegram") ? mocks.telegram(b) : apiFetch<AuthTokens>("/auth/telegram", { method: "POST", json: b, auth: false }),
    me: () => (m("auth") ? mocks.me() : apiFetch<RawUserProfile>("/auth/me").then(toUser)),
    updateMe: (b: { display_name?: string; active_mode?: Mode }) =>
      m("account") ? mocks.updateMe(b) : apiFetch<RawUserProfile>("/auth/me", { method: "PATCH", json: b }).then(toUser),
    changePassword: (b: { current_password?: string; new_password: string }) =>
      m("account") ? mocks.changePassword(b) : apiFetch<unknown>("/auth/password", { method: "POST", json: b }),
    logoutLocal: () => {
      if (m("auth")) mocks.logout();
    },
  },
  wallet: {
    get: () => (m("wallet") ? mocks.wallet() : apiFetch<Wallet>("/wallet")),
    ledger: () => (m("wallet") ? mocks.ledger() : apiFetch<LedgerList>("/wallet/ledger")),
    deposits: () => (m("wallet") ? mocks.deposits() : apiFetch<DepositList>("/billing/deposits")),
    withdrawals: () => (m("wallet") ? mocks.withdrawals() : apiFetch<WithdrawalList>("/publisher/withdrawals")),
    depositAddress: (network: string) =>
      m("wallet") ? mocks.depositAddress(network) : apiFetch<DepositAddress>(`/billing/deposit-address?network=${network}`),
    // Mobile Money n'est pas encore en place côté backend (reporté) : reste forcé en mode simulé.
    mobileMoneyDeposit: (b: { amount_fcfa: number; country: string; phone: string }) =>
      mocks.mobileMoneyDeposit(b),
    exchangeQuote: (usd: number) => mocks.exchangeQuote(usd),
    // Retraits : USDT sur TON uniquement (/publisher/withdrawals). "address" doit être une adresse TON valide.
    withdraw: (b: { amount: number; address: string; memo?: string }) =>
      m("wallet") ? mocks.withdraw(b) : apiFetch<WithdrawalList["items"][number]>("/publisher/withdrawals", { method: "POST", json: b }),
  },
  campaigns: {
    list: () => (m("campaigns") ? mocks.campaigns() : apiFetch<CampaignList>("/advertiser/campaigns")),
    get: (id: string) => (m("campaigns") ? mocks.campaign(id) : apiFetch<Campaign>(`/advertiser/campaigns/${id}`)),
    // Forme exacte attendue par CampaignCreateRequest / CreativeInput côté backend :
    // une langue et une catégorie uniques (jamais un tableau), et "copy" (pas "text").
    create: (b: {
      name: string;
      format: CampaignFormat;
      language: string;
      category: string | null;
      cpm?: number;
      cpc?: number;
      creatives: { copy: string; buttonLabel: string; destinationUrl: string; imageUrl: string | null; title?: string }[];
    }) => (m("campaigns") ? mocks.createCampaign(b) : apiFetch<Campaign>("/advertiser/campaigns", { method: "POST", json: b })),
    fund: (id: string, amount: number) =>
      m("campaigns") ? mocks.fundCampaign(id, amount) : apiFetch<Campaign>(`/advertiser/campaigns/${id}`, { method: "PATCH", json: { addBudget: amount } }),
    setStatus: (id: string, status: Campaign["status"]) =>
      m("campaigns") ? mocks.setCampaignStatus(id, status) : apiFetch<Campaign>(`/advertiser/campaigns/${id}`, { method: "PATCH", json: { status } }),
    addCreative: (id: string, b: { copy: string; buttonLabel: string; destinationUrl: string; imageUrl: string | null }) =>
      m("campaigns") ? mocks.addCreative(id, b) : apiFetch<Creative>(`/advertiser/campaigns/${id}/creatives`, { method: "POST", json: b }),
    updateCreative: (id: string, kid: string, b: { isActive: boolean }) =>
      m("campaigns") ? mocks.updateCreative(id, kid, b) : apiFetch<Creative>(`/advertiser/campaigns/${id}/creatives/${kid}`, { method: "PATCH", json: b }),
    deleteCreative: (id: string, kid: string) =>
      m("campaigns") ? mocks.deleteCreative(id, kid) : apiFetch<unknown>(`/advertiser/campaigns/${id}/creatives/${kid}`, { method: "DELETE" }),
    generateText: (b: { prompt: string }) =>
      m("campaigns")
        ? mocks.generateText(b)
        : apiFetch<{ copy: string }>("/advertiser/creatives/generate", { method: "POST", json: b }).then((r) => ({ text: r.copy })),
    stats: () => (m("campaigns") ? mocks.advertiserStats() : apiFetch<AdvertiserStats>("/advertiser/stats")),
  },
  channels: {
    list: () => (m("channels") ? mocks.channels() : apiFetch<ChannelList>("/publisher/channels")),
    // Le backend n'expose pas encore GET /publisher/channels/{id} : on retrouve
    // la chaîne dans la liste complète, le temps que cette route soit ajoutée.
    get: async (id: string) => {
      if (m("channels")) return mocks.channel(id);
      const { items } = await apiFetch<ChannelList>("/publisher/channels");
      const found = items.find((c) => c.id === id);
      if (!found) throw new ApiError(404, "not_found", "Channel not found");
      return found;
    },
    stats: (id: string) => (m("channels") ? mocks.channelStats(id) : apiFetch<ChannelStats>(`/publisher/channels/${id}/stats`)),
    create: (b: { publicLink: string; title: string; language: string; category: string; adsPerDay: number }) =>
      m("channels") ? mocks.createChannel(b) : apiFetch<Channel>("/publisher/channels", { method: "POST", json: b }),
    start: (id: string) => (m("channels") ? mocks.startChannel(id) : apiFetch<Channel>(`/publisher/channels/${id}/start`, { method: "POST" })),
    setPaused: (id: string, paused: boolean) =>
      m("channels") ? mocks.setChannelPaused(id, paused) : apiFetch<Channel>(`/publisher/channels/${id}/${paused ? "suspend" : "resume"}`, { method: "POST" }),
    update: (id: string, b: { adsPerDay: number }) =>
      m("channels") ? mocks.updateChannel(id, b) : apiFetch<Channel>(`/publisher/channels/${id}`, { method: "PATCH", json: b }),
    publisherStats: () => (m("channels") ? mocks.publisherStats() : apiFetch<PublisherStats>("/publisher/stats")),
  },
  miniapps: {
    list: () => (m("miniapps") ? mocks.miniapps() : apiFetch<MiniAppList>("/publisher/mini-apps")),
    // Même limitation que pour les chaînes : pas de GET .../mini-apps/{id} côté backend pour l'instant.
    get: async (id: string) => {
      if (m("miniapps")) return mocks.miniapp(id);
      const { items } = await apiFetch<MiniAppList>("/publisher/mini-apps");
      const found = items.find((a) => a.id === id);
      if (!found) throw new ApiError(404, "not_found", "Mini App not found");
      return found;
    },
    create: (b: { name: string; url: string }) =>
      m("miniapps") ? mocks.createMiniapp(b) : apiFetch<MiniApp>("/publisher/mini-apps", { method: "POST", json: b }),
  },
  account: {
    notifications: () => (m("account") ? mocks.notifications() : apiFetch<Notification[]>("/notifications")),
    markRead: () => (m("account") ? mocks.markNotificationsRead() : apiFetch<unknown>("/notifications/read", { method: "POST" })),
    // Le parrainage existe pour les deux rôles, mais sur deux routes distinctes.
    referrals: (mode: Mode) =>
      m("referrals") ? mocks.referrals() : apiFetch<Referrals>(mode === "publisher" ? "/publisher/referrals" : "/advertiser/referrals"),
    buyPremium: () => (m("billing") ? mocks.buyPremium() : apiFetch<unknown>("/advertiser/premium/subscribe", { method: "POST" })),
  },
};
