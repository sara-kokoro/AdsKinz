import { API_BASE, apiFetch } from "./client";
import { mocks } from "./mocks";
import type {
  AuthTokens, Campaign, Channel, ChannelStats, Creative, DepositAddress, DepositList, ExchangeQuote,
  LedgerList, MiniApp, Mode, Notification, Referrals, Stats, User, Wallet, WithdrawalList,
} from "./types";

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
    me: () => (m("auth") ? mocks.me() : apiFetch<User>("/auth/me")),
    updateMe: (b: { display_name?: string; active_mode?: Mode }) =>
      m("account") ? mocks.updateMe(b) : apiFetch<User>("/auth/me", { method: "PATCH", json: b }),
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
    list: () => (m("campaigns") ? mocks.campaigns() : apiFetch<Campaign[]>("/advertiser/campaigns")),
    get: (id: string) => (m("campaigns") ? mocks.campaign(id) : apiFetch<Campaign>(`/advertiser/campaigns/${id}`)),
    create: (b: Parameters<typeof mocks.createCampaign>[0]) =>
      m("campaigns") ? mocks.createCampaign(b) : apiFetch<Campaign>("/advertiser/campaigns", { method: "POST", json: b }),
    fund: (id: string, amount: number) =>
      m("campaigns") ? mocks.fundCampaign(id, amount) : apiFetch<Campaign>(`/advertiser/campaigns/${id}/fund`, { method: "POST", json: { amount } }),
    setStatus: (id: string, status: Campaign["status"]) =>
      m("campaigns") ? mocks.setCampaignStatus(id, status) : apiFetch<Campaign>(`/advertiser/campaigns/${id}/status`, { method: "POST", json: { status } }),
    addCreative: (id: string, b: { text: string; buttonLabel: string; imageUrl: string | null }) =>
      m("campaigns") ? mocks.addCreative(id, b) : apiFetch<Creative>(`/advertiser/campaigns/${id}/creatives`, { method: "POST", json: b }),
    updateCreative: (id: string, kid: string, b: { active: boolean }) =>
      m("campaigns") ? mocks.updateCreative(id, kid, b) : apiFetch<Creative>(`/advertiser/campaigns/${id}/creatives/${kid}`, { method: "PATCH", json: b }),
    deleteCreative: (id: string, kid: string) =>
      m("campaigns") ? mocks.deleteCreative(id, kid) : apiFetch<unknown>(`/advertiser/campaigns/${id}/creatives/${kid}`, { method: "DELETE" }),
    generateText: (b: { prompt: string }) =>
      m("campaigns") ? mocks.generateText(b) : apiFetch<{ text: string }>("/advertiser/creatives/generate", { method: "POST", json: b }),
    stats: () => (m("campaigns") ? mocks.advertiserStats() : apiFetch<Stats>("/advertiser/stats")),
  },
  channels: {
    list: () => (m("channels") ? mocks.channels() : apiFetch<Channel[]>("/publisher/channels")),
    get: (id: string) => (m("channels") ? mocks.channel(id) : apiFetch<Channel>(`/publisher/channels/${id}`)),
    stats: (id: string) => (m("channels") ? mocks.channelStats(id) : apiFetch<ChannelStats>(`/publisher/channels/${id}/stats`)),
    create: (b: { publicLink: string; title: string; language: string; category: string; adsPerDay: number }) =>
      m("channels") ? mocks.createChannel(b) : apiFetch<Channel>("/publisher/channels", { method: "POST", json: b }),
    start: (id: string) => (m("channels") ? mocks.startChannel(id) : apiFetch<Channel>(`/publisher/channels/${id}/start`, { method: "POST" })),
    setPaused: (id: string, paused: boolean) =>
      m("channels") ? mocks.setChannelPaused(id, paused) : apiFetch<Channel>(`/publisher/channels/${id}/${paused ? "suspend" : "resume"}`, { method: "POST" }),
    update: (id: string, b: { adsPerDay: number }) =>
      m("channels") ? mocks.updateChannel(id, b) : apiFetch<Channel>(`/publisher/channels/${id}`, { method: "PATCH", json: b }),
    publisherStats: () => (m("channels") ? mocks.publisherStats() : apiFetch<Stats>("/publisher/stats")),
  },
  miniapps: {
    list: () => (m("miniapps") ? mocks.miniapps() : apiFetch<MiniApp[]>("/publisher/mini-apps")),
    get: (id: string) => (m("miniapps") ? mocks.miniapp(id) : apiFetch<MiniApp>(`/publisher/mini-apps/${id}`)),
    create: (b: { name: string; url: string }) =>
      m("miniapps") ? mocks.createMiniapp(b) : apiFetch<MiniApp>("/publisher/mini-apps", { method: "POST", json: b }),
  },
  account: {
    notifications: () => (m("account") ? mocks.notifications() : apiFetch<Notification[]>("/notifications")),
    markRead: () => (m("account") ? mocks.markNotificationsRead() : apiFetch<unknown>("/notifications/read", { method: "POST" })),
    referrals: () => (m("referrals") ? mocks.referrals() : apiFetch<Referrals>("/advertiser/referrals")),
    buyPremium: () => (m("billing") ? mocks.buyPremium() : apiFetch<unknown>("/advertiser/premium/subscribe", { method: "POST" })),
  },
};
