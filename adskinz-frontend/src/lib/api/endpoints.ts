import { ApiError, apiFetch } from "./client";
import type {
  AdminChannel, AdminList, AdminOverview, AdminSession, AdminUser, Anomaly, AuditEntry, FinancePeriod, Finances,
  ModerationResult, QueueCampaign, QueueChannel, QueueMiniApp, QueueResponse, QueueWithdrawal,
} from "./admin-types";
import type {
  AuthTokens, Campaign, CampaignFormat, CampaignList, Channel, ChannelList, ChannelStats, Creative, DepositAddress,
  DepositList, LedgerList, MiniApp, MiniAppList, Mode, Notification, RawUserProfile,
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

const qs = (p: Record<string, string | number | boolean | undefined | null>) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== "") u.set(k, String(v));
  const out = u.toString();
  return out ? `?${out}` : "";
};
const A = { admin: true } as const;

export const api = {
  auth: {
    register: (b: { email: string; password: string; password_confirm: string; display_name: string; role: Mode; referral_code?: string }) =>
      apiFetch<{ email: string }>("/auth/register", { method: "POST", json: b, auth: false }),
    verifyEmail: (b: { email: string; code: string }) =>
      apiFetch<AuthTokens>("/auth/verify-email", { method: "POST", json: b, auth: false }),
    resendCode: (b: { email: string }) =>
      apiFetch<unknown>("/auth/resend-verification", { method: "POST", json: b, auth: false }),
    login: (b: { email: string; password: string }) =>
      apiFetch<AuthTokens>("/auth/login", { method: "POST", json: b, auth: false }),
    telegram: (b: Record<string, string | number>) =>
      apiFetch<AuthTokens>("/auth/telegram", { method: "POST", json: b, auth: false }),
    me: () => apiFetch<RawUserProfile>("/auth/me").then(toUser),
    updateMe: (b: { display_name?: string; active_mode?: Mode }) =>
      apiFetch<RawUserProfile>("/auth/me", { method: "PATCH", json: b }).then(toUser),
    changePassword: (b: { current_password?: string; new_password: string }) =>
      apiFetch<unknown>("/auth/password", { method: "POST", json: b }),
    // Rien à faire côté serveur : la déconnexion efface simplement la session locale.
    logoutLocal: () => {},
  },
  wallet: {
    get: () => apiFetch<Wallet>("/wallet"),
    ledger: () => apiFetch<LedgerList>("/wallet/ledger"),
    deposits: () => apiFetch<DepositList>("/billing/deposits"),
    withdrawals: () => apiFetch<WithdrawalList>("/publisher/withdrawals"),
    depositAddress: (network: string) => apiFetch<DepositAddress>(`/billing/deposit-address?network=${network}`),
    // Retraits : USDT sur TON uniquement (/publisher/withdrawals). "address" doit être une adresse TON valide.
    withdraw: (b: { amount: number; address: string; memo?: string }) =>
      apiFetch<WithdrawalList["items"][number]>("/publisher/withdrawals", { method: "POST", json: b }),
  },
  campaigns: {
    list: () => apiFetch<CampaignList>("/advertiser/campaigns"),
    get: (id: string) => apiFetch<Campaign>(`/advertiser/campaigns/${id}`),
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
    }) => apiFetch<Campaign>("/advertiser/campaigns", { method: "POST", json: b }),
    fund: (id: string, amount: number) =>
      apiFetch<Campaign>(`/advertiser/campaigns/${id}`, { method: "PATCH", json: { addBudget: amount } }),
    setStatus: (id: string, status: Campaign["status"]) =>
      apiFetch<Campaign>(`/advertiser/campaigns/${id}`, { method: "PATCH", json: { status } }),
    addCreative: (id: string, b: { copy: string; buttonLabel: string; destinationUrl: string; imageUrl: string | null }) =>
      apiFetch<Creative>(`/advertiser/campaigns/${id}/creatives`, { method: "POST", json: b }),
    updateCreative: (id: string, kid: string, b: { isActive: boolean }) =>
      apiFetch<Creative>(`/advertiser/campaigns/${id}/creatives/${kid}`, { method: "PATCH", json: b }),
    deleteCreative: (id: string, kid: string) =>
      apiFetch<unknown>(`/advertiser/campaigns/${id}/creatives/${kid}`, { method: "DELETE" }),
    generateText: (b: { prompt: string }) =>
      apiFetch<{ copy: string }>("/advertiser/creatives/generate", { method: "POST", json: b }).then((r) => ({ text: r.copy })),
    stats: () => apiFetch<AdvertiserStats>("/advertiser/stats"),
  },
  channels: {
    list: () => apiFetch<ChannelList>("/publisher/channels"),
    // Le backend n'expose pas encore GET /publisher/channels/{id} : on retrouve
    // la chaîne dans la liste complète, le temps que cette route soit ajoutée.
    get: async (id: string) => {
      const { items } = await apiFetch<ChannelList>("/publisher/channels");
      const found = items.find((c) => c.id === id);
      if (!found) throw new ApiError(404, "not_found", "Channel not found");
      return found;
    },
    stats: (id: string) => apiFetch<ChannelStats>(`/publisher/channels/${id}/stats`),
    create: (b: { publicLink: string; title: string; language: string; category: string; adsPerDay: number }) =>
      apiFetch<Channel>("/publisher/channels", { method: "POST", json: b }),
    start: (id: string) => apiFetch<Channel>(`/publisher/channels/${id}/start`, { method: "POST" }),
    setPaused: (id: string, paused: boolean) =>
      apiFetch<Channel>(`/publisher/channels/${id}/${paused ? "suspend" : "resume"}`, { method: "POST" }),
    update: (id: string, b: { adsPerDay: number }) =>
      apiFetch<Channel>(`/publisher/channels/${id}`, { method: "PATCH", json: b }),
    publisherStats: () => apiFetch<PublisherStats>("/publisher/stats"),
  },
  miniapps: {
    list: () => apiFetch<MiniAppList>("/publisher/mini-apps"),
    // Même limitation que pour les chaînes : pas de GET .../mini-apps/{id} côté backend pour l'instant.
    get: async (id: string) => {
      const { items } = await apiFetch<MiniAppList>("/publisher/mini-apps");
      const found = items.find((a) => a.id === id);
      if (!found) throw new ApiError(404, "not_found", "Mini App not found");
      return found;
    },
    create: (b: { name: string; url: string }) => apiFetch<MiniApp>("/publisher/mini-apps", { method: "POST", json: b }),
  },
  account: {
    notifications: () => apiFetch<Notification[]>("/notifications"),
    markRead: () => apiFetch<unknown>("/notifications/read", { method: "POST" }),
    // Le parrainage existe pour les deux rôles, mais sur deux routes distinctes.
    referrals: (mode: Mode) => apiFetch<Referrals>(mode === "publisher" ? "/publisher/referrals" : "/advertiser/referrals"),
    buyPremium: () => apiFetch<unknown>("/advertiser/premium/subscribe", { method: "POST" }),
  },
  // Console admin : session séparée (voir lib/api/session.ts), jamais mélangée à celle de l'utilisateur.
  admin: {
    requestCode: () => apiFetch<{ sent: true; expiresIn: number }>("/admin/auth/request-code", { method: "POST", auth: false }),
    verifyCode: (b: { code: string; password: string }) =>
      apiFetch<AdminSession>("/admin/auth/verify-code", { method: "POST", json: b, auth: false }),
    overview: () => apiFetch<AdminOverview>("/admin/overview", A),
    queueCampaigns: (page = 1) => apiFetch<QueueResponse<QueueCampaign>>(`/admin/queue/campaigns${qs({ page })}`, A),
    queueChannels: (page = 1) => apiFetch<QueueResponse<QueueChannel>>(`/admin/queue/channels${qs({ page })}`, A),
    queueMiniApps: (page = 1) => apiFetch<QueueResponse<QueueMiniApp>>(`/admin/queue/mini-apps${qs({ page })}`, A),
    queueWithdrawals: (status: "pending" | "approved" = "pending", page = 1) =>
      apiFetch<QueueResponse<QueueWithdrawal>>(`/admin/queue/withdrawals${qs({ status, page })}`, A),
    approve: (kind: "campaigns" | "channels" | "mini-apps" | "withdrawals", id: string) =>
      apiFetch<ModerationResult>(`/admin/queue/${kind}/${id}/approve`, { ...A, method: "POST", json: {} }),
    reject: (kind: "campaigns" | "channels" | "mini-apps" | "withdrawals", id: string, reason: string) =>
      apiFetch<ModerationResult>(`/admin/queue/${kind}/${id}/reject`, { ...A, method: "POST", json: { reason } }),
    markPaid: (id: string, txHash: string) =>
      apiFetch<ModerationResult>(`/admin/queue/withdrawals/${id}/mark-paid`, { ...A, method: "POST", json: { txHash } }),
    channels: (p: { search?: string; page?: number } = {}) => apiFetch<AdminList<AdminChannel>>(`/admin/channels${qs(p)}`, A),
    channelAction: (id: string, action: "start" | "suspend" | "resume") =>
      apiFetch<unknown>(`/admin/channels/${id}/${action}`, { ...A, method: "POST", json: {} }),
    users: (p: { role: "advertiser" | "publisher"; search?: string; page?: number }) =>
      apiFetch<AdminList<AdminUser>>(`/admin/users${qs(p)}`, A),
    blockAccount: (role: "advertiser" | "publisher", id: string, b: { blocked: boolean; reason: string }) =>
      apiFetch<unknown>(`/admin/accounts/${role}/${id}/block`, { ...A, method: "POST", json: b }),
    finances: (period: FinancePeriod) => apiFetch<Finances>(`/admin/finances${qs({ period })}`, A),
    anomalies: (resolved?: boolean) => apiFetch<AdminList<Anomaly>>(`/admin/anomalies${qs({ resolved })}`, A),
    resolveAnomaly: (id: string) => apiFetch<unknown>(`/admin/anomalies/${id}/resolve`, { ...A, method: "POST", json: {} }),
    audit: (p: { action?: string; page?: number } = {}) => apiFetch<AdminList<AuditEntry>>(`/admin/audit${qs(p)}`, A),
  },
};
