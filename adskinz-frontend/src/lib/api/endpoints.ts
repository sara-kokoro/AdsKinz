import { ApiError, apiFetch } from "./client";
import type {
  AdminChannel, AdminChannelDetail, AdminList, AdminOverview, AdminSession, AdminUser, Anomaly, AuditEntry, FinancePeriod, Finances,
  ModerationResult, QueueCampaign, QueueChannel, QueueMiniApp, QueueResponse, QueueWithdrawal,
} from "./admin-types";
import type {
  AuthTokens, Campaign, CampaignFormat, CampaignList, Channel, ChannelList, ChannelLookup, ChannelStats, Creative, DepositAddress,
  DepositList, LedgerList, MiniApp, MiniAppList, Mode, Notification, RawUserProfile,
  AdvertiserStats, DailyPoint, PublisherStats, Referrals, User, Wallet, WithdrawalList,
} from "./types";

// GET/PATCH /auth/me répond en snake_case (comme tout endpoint auth/billing) :
// cette fonction est le seul endroit qui connaît cette forme brute.
// Le backend stocke déjà le « @ » devant le pseudo : on l'enlève, l'affichage le remet.
export type Placement = { placementId: string; channelName: string; channelLogo?: string | null; views?: number; channelLink: string | null; isPrivate: boolean; live: boolean; postLink: string | null; postedAt: string };
type PrivatePreview = { title: string; subscribers: number | null; minSubscribers: number; botReady: boolean; photo: string | null; suggestedCategory: string | null; suggestedLanguage: string | null };

export type DepositEntry = {
  id: string; kind: "momo" | "crypto"; status: "pending" | "credited" | "cancelled" | "expired"; network: string;
  operator: string | null; country: string | null; phone: string | null; amountUsd: number;
  currency: string | null; localTotal: number | null; createdAt: string;
  confirmations: number | null; required: number | null; txHash: string | null;
};

const cleanHandle = (h: string | null) => (h ? h.replace(/^@+/, "") : null);

function toUser(r: RawUserProfile): User {
  return {
    id: r.id,
    displayName: r.display_name ?? cleanHandle(r.telegram_username) ?? r.email ?? "Toi",
    email: r.email,
    emailVerified: r.email_verified,
    telegramUsername: cleanHandle(r.telegram_username),
    avatarUrl: r.photo_url,
    activeMode: r.active_mode ?? r.role,
    hasPassword: r.has_password,
  };
}


// ---- Adaptateurs : le backend nomme certains champs autrement que les composants ----
type RawChannel = {
  id: string; name: string; language: string; subscribers: number; status: Channel["status"];
  publicLink: string | null; privateLink: string | null; logoUrl: string | null; category: string | null;
  maxAdsPerDay: number; trustEndsAt: string | null; botAdminVerified: boolean; rejectionReason: string | null;
  impressions: number; earnings: number; createdAt: string | null;
  telegramChatId: number | null; telegramUsername: string | null; description: string | null;
  adminUsername: string | null; categorySource: string | null; subscribersUpdatedAt: string | null;
  preferredSlots: Record<string, number[]> | null; trustHoursLeft: number; effectiveMaxAdsPerDay: number;
  adsToday: number; approvedAt: string | null; startedAt: string | null; botAdminCheckedAt: string | null;
  suspendedAt: string | null; archivedAt: string | null; lastAdPostedAt: string | null;
};
const toChannel = (c: RawChannel): Channel => ({
  id: c.id,
  title: c.name,
  publicLink: c.publicLink ?? c.privateLink ?? "",
  language: c.language,
  category: c.category ?? "other",
  subscribers: c.subscribers,
  adsPerDay: c.maxAdsPerDay,
  status: c.status,
  suspendReason: c.status === "suspended" && !c.botAdminVerified ? "bot_not_admin" : null,
  trustEndsAt: c.trustEndsAt,
  earned: Number(c.earnings),
  views: c.impressions,
  createdAt: c.createdAt ?? "",
  logoUrl: c.logoUrl,
  botAdminVerified: c.botAdminVerified,
  rejectionReason: c.rejectionReason,
  telegramChatId: c.telegramChatId ?? null,
  telegramUsername: c.telegramUsername ?? null,
  description: c.description ?? null,
  adminUsername: c.adminUsername ?? null,
  privateLink: c.privateLink ?? null,
  categorySource: c.categorySource ?? null,
  subscribersUpdatedAt: c.subscribersUpdatedAt ?? null,
  preferredSlots: c.preferredSlots ?? null,
  trustHoursLeft: c.trustHoursLeft ?? 0,
  effectiveAdsPerDay: c.effectiveMaxAdsPerDay ?? c.maxAdsPerDay,
  adsToday: c.adsToday ?? 0,
  approvedAt: c.approvedAt ?? null,
  startedAt: c.startedAt ?? null,
  botAdminCheckedAt: c.botAdminCheckedAt ?? null,
  suspendedAt: c.suspendedAt ?? null,
  archivedAt: c.archivedAt ?? null,
  lastAdPostedAt: c.lastAdPostedAt ?? null,
});
type RawMiniApp = {
  id: string; name: string; url: string; kinzKey: string | null; status: string;
  impressions: number; earnings: number; createdAt: string | null;
};
const toMiniApp = (m: RawMiniApp): MiniApp => ({
  id: m.id,
  name: m.name,
  url: m.url,
  sdkKey: m.kinzKey ?? "",
  status: (m.status === "active" || m.status === "pending_moderation" || m.status === "rejected" ? m.status : "paused") as MiniApp["status"],
  impressions: m.impressions,
  earned: Number(m.earnings),
  createdAt: m.createdAt ?? "",
});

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
    linkEmail: (b: { email: string; password: string; password_confirm: string }) =>
      apiFetch<{ email: string }>("/auth/link/email", { method: "POST", json: b }),
    linkEmailVerify: (b: { code: string }) =>
      apiFetch<RawUserProfile>("/auth/link/email/verify", { method: "POST", json: b }).then(toUser),
    linkTelegram: (b: Record<string, string | number>) =>
      apiFetch<RawUserProfile>("/auth/link/telegram", { method: "POST", json: b }).then(toUser),
    changePassword: (b: { current_password?: string; new_password: string }) =>
      apiFetch<unknown>("/auth/password", { method: "POST", json: b }),
    // Rien à faire côté serveur : la déconnexion efface simplement la session locale.
    logoutLocal: () => {},
  },
  wallet: {
    get: () => apiFetch<Wallet>("/wallet"),
    ledger: () => apiFetch<LedgerList>("/wallet/ledger"),
    exchange: (amountUsd: number) => apiFetch<{ fcfaCredited: number }>("/wallet/exchange", { method: "POST", json: { amountUsd } }),
    deposits: () => apiFetch<DepositList>("/billing/deposits"),
    withdrawals: () => apiFetch<WithdrawalList>("/publisher/withdrawals"),
    depositNetworks: () => apiFetch<{ items: { id: string; label: string; asset: string; provider?: string; min_deposit?: number }[] }>("/billing/deposit-networks"),
    depositAddress: (network: string) => apiFetch<DepositAddress>(`/billing/deposit-address?network=${network}`),
    paymentoCheckout: (network: string, amount: number) => apiFetch<{ payment_url: string }>("/billing/paymento-order", { method: "POST", json: { network, amount } }),
    momoCheckout: (b: { amount: number; country: string; operator: string; phone: string; name: string }) =>
      apiFetch<{ payment_url: string }>("/billing/momo-order", { method: "POST", json: b, timeoutMs: 45000 }),
    momoCheck: () => apiFetch<{ credited: number }>("/billing/momo-check", { method: "POST" }),
    momoRates: () => apiFetch<{ feeRate: number; deposit: Record<string, number>; withdraw: Record<string, number> }>("/billing/momo-rates"),
    depositHistory: () => apiFetch<{ items: DepositEntry[] }>("/billing/deposit-history"),
    momoRefresh: (id: string) => apiFetch<DepositEntry>(`/billing/momo-orders/${id}/refresh`, { method: "POST" }),
    paymentoCheck: () => apiFetch<{ credited: number }>("/billing/paymento-check", { method: "POST" }),
    // Retraits : USDT sur TON ("UQ…") ou BEP20 / BNB Smart Chain ("0x…").
    withdraw: (b: { amount: number; address: string; network: "ton" | "bnb" | "mobile" | "paypal"; memo?: string; country?: string; operator?: string; holder?: string }) =>
      apiFetch<WithdrawalList["items"][number]>("/publisher/withdrawals", { method: "POST", json: b }),
  },
  campaigns: {
    placements: (id: string, page = 1) =>
      apiFetch<{ items: Placement[]; total: number; page: number; pageSize: number }>(`/advertiser/campaigns/${id}/recent-placements?page=${page}`),
    invite: (id: string, placementId: string) =>
      apiFetch<{ inviteLink: string; postLink: string | null }>(`/advertiser/campaigns/${id}/placements/${placementId}/invite`, { method: "POST" }),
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
    updateSettings: (id: string, b: { cpm?: number; cpc?: number; dailyBudget?: number }) =>
      apiFetch<Campaign>(`/advertiser/campaigns/${id}`, { method: "PATCH", json: b }),
    setStatus: (id: string, status: Campaign["status"]) =>
      apiFetch<Campaign>(`/advertiser/campaigns/${id}`, { method: "PATCH", json: { status } }),
    addCreative: (id: string, b: { copy: string; buttonLabel: string; destinationUrl: string; imageUrl: string | null }) =>
      apiFetch<Creative>(`/advertiser/campaigns/${id}/creatives`, { method: "POST", json: b }),
    updateCreative: (id: string, kid: string, b: { isActive?: boolean; copy?: string; buttonLabel?: string; destinationUrl?: string; imageUrl?: string | null }) =>
      apiFetch<Creative>(`/advertiser/campaigns/${id}/creatives/${kid}`, { method: "PATCH", json: b }),
    deleteCreative: (id: string, kid: string) =>
      apiFetch<unknown>(`/advertiser/campaigns/${id}/creatives/${kid}`, { method: "DELETE" }),
    generateText: (b: { prompt: string }) =>
      apiFetch<{ copy: string }>("/advertiser/creatives/generate", { method: "POST", json: b }).then((r) => ({ text: r.copy })),
    linkPreview: (link: string) => apiFetch<{ found: boolean; title?: string; logo?: string | null }>(`/advertiser/link-preview${qs({ link })}`),
    uploadImage: async (file: File) => {
      const r = await apiFetch<{ upload_url: string; public_url: string; content_type: string }>("/advertiser/creatives/upload-url", { method: "POST", json: { contentType: file.type } });
      const put = await fetch(r.upload_url, { method: "PUT", headers: { "Content-Type": r.content_type }, body: file });
      if (!put.ok) throw new Error("upload failed");
      return r.public_url;
    },
    stats: () => apiFetch<AdvertiserStats>("/advertiser/stats"),
    campaignStats: (id: string) => apiFetch<{ series: DailyPoint[] }>(`/advertiser/campaigns/${id}/stats`),
  },
  privateChannels: {
    list: () => apiFetch<{ telegramLinked: boolean; items: { chatId: string; title: string }[] }>("/publisher/private-channels"),
    preview: (chatId: string) => apiFetch<PrivatePreview>(`/publisher/private-channels/${chatId}`, { timeoutMs: 60000 }),
    create: (b: { chatId: string; language: string; category: string; maxAdsPerDay: number; preferredSlots: Record<string, number[]> | null; consent: boolean }) =>
      apiFetch<RawChannel>("/publisher/private-channels", { method: "POST", json: b, timeoutMs: 60000 }).then(toChannel),
  },
  channels: {
    list: () =>
      apiFetch<{ items: RawChannel[]; total: number }>("/publisher/channels").then((r) => ({ items: r.items.map(toChannel), total: r.total })),
    // Le backend n'expose pas GET /publisher/channels/{id} : on retrouve la chaîne dans la liste.
    get: async (id: string) => {
      const { items } = await apiFetch<{ items: RawChannel[] }>("/publisher/channels");
      const found = items.find((c) => c.id === id);
      if (!found) throw new ApiError(404, "not_found", "Channel not found");
      return toChannel(found);
    },
    stats: (id: string) => apiFetch<ChannelStats>(`/publisher/channels/${id}/stats`),
    // Lit nom, photo, abonnés et doublon directement sur Telegram.
    lookup: (link: string) => apiFetch<ChannelLookup>(`/publisher/channels/lookup${qs({ link })}`),
    verifyBot: (id: string) => apiFetch<RawChannel>(`/publisher/channels/${id}/verify-bot`, { method: "POST" }).then(toChannel),
    // Le nom est facultatif : s'il manque, le backend prend le nom officiel du canal sur Telegram.
    create: (b: { publicLink: string; title?: string; adminUsername?: string; language: string; category: string; adsPerDay: number; preferredSlots?: Record<string, number[]> | null }) =>
      apiFetch<RawChannel>("/publisher/channels", {
        method: "POST",
        json: { publicLink: b.publicLink, name: b.title ?? "", adminUsername: b.adminUsername ?? "", language: b.language, category: b.category, maxAdsPerDay: b.adsPerDay, preferredSlots: b.preferredSlots ?? null },
      }).then(toChannel),
    // « Supprimer » : la chaîne est archivée (les gains et l'historique restent en base).
    archive: (id: string) => apiFetch<RawChannel>(`/publisher/channels/${id}/archive`, { method: "POST" }).then(toChannel),
    start: (id: string) => apiFetch<RawChannel>(`/publisher/channels/${id}/start`, { method: "POST" }).then(toChannel),
    setPaused: (id: string, paused: boolean) =>
      apiFetch<RawChannel>(`/publisher/channels/${id}/${paused ? "suspend" : "resume"}`, { method: "POST" }).then(toChannel),
    update: (id: string, b: { adsPerDay?: number; adminUsername?: string; preferredSlots?: Record<string, number[]> | null }) =>
      apiFetch<RawChannel>(`/publisher/channels/${id}`, {
        method: "PATCH",
        json: {
          ...(b.adsPerDay !== undefined ? { maxAdsPerDay: b.adsPerDay } : {}),
          ...(b.adminUsername !== undefined ? { adminUsername: b.adminUsername } : {}),
          ...(b.preferredSlots !== undefined ? { preferredSlots: b.preferredSlots } : {}),
        },
      }).then(toChannel),
    publisherStats: () => apiFetch<PublisherStats>("/publisher/stats"),
  },
  miniapps: {
    list: () =>
      apiFetch<{ items: RawMiniApp[]; total: number }>("/publisher/mini-apps").then((r) => ({ items: r.items.map(toMiniApp), total: r.total })),
    get: async (id: string) => {
      const { items } = await apiFetch<{ items: RawMiniApp[] }>("/publisher/mini-apps");
      const found = items.find((a) => a.id === id);
      if (!found) throw new ApiError(404, "not_found", "Mini App not found");
      return toMiniApp(found);
    },
    // Le backend exige la liste des formats : une Mini App ne sert que l'interstitiel.
    create: (b: { name: string; url: string }) =>
      apiFetch<RawMiniApp>("/publisher/mini-apps", { method: "POST", json: { ...b, formats: ["interstitial"] } }).then(toMiniApp),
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
    houseAds: () => apiFetch<{ items: { id: string; title: string; textFr: string; status: string; posts: number }[] }>("/admin/house-ads", A),
    createHouseAd: (b: { title: string; text_fr: string; text_en: string; image_url: string | null }) =>
      apiFetch<{ id: string }>("/admin/house-ads", { ...A, method: "POST", json: b }),
    houseAdAction: (id: string, action: "start" | "stop") =>
      apiFetch<{ status: string }>(`/admin/house-ads/${id}/${action}`, { ...A, method: "POST", json: {} }),
    requestCode: () => apiFetch<{ sent: true; expiresIn: number }>("/admin/auth/request-code", { method: "POST", auth: false }),
    verifyCode: (b: { code: string; password: string }) =>
      apiFetch<AdminSession>("/admin/auth/verify-code", { method: "POST", json: b, auth: false }),
    overview: () => apiFetch<AdminOverview>("/admin/overview", A),
    queueCampaigns: (page = 1) => apiFetch<QueueResponse<QueueCampaign>>(`/admin/queue/campaigns${qs({ page })}`, A),
    queueChannels: (page = 1) => apiFetch<QueueResponse<QueueChannel>>(`/admin/queue/channels${qs({ page })}`, A),
    queueMiniApps: (page = 1) => apiFetch<QueueResponse<QueueMiniApp>>(`/admin/queue/mini-apps${qs({ page })}`, A),
    sweeps: () => apiFetch<{ items: { id: string; network: string; amountUsd: number; status: string; error: string | null }[]; btc: { enabled: boolean; thresholdUsd: number; pendingUsd?: number; outputs?: number; error: string | null } }>("/admin/sweeps", A),
    runSweeps: () => apiFetch<{ started: boolean }>("/admin/sweeps/run", { ...A, method: "POST" }),
    queueWithdrawals: (status: "pending" | "approved" = "pending", page = 1) =>
      apiFetch<QueueResponse<QueueWithdrawal>>(`/admin/queue/withdrawals${qs({ status, page })}`, A),
    approve: (kind: "campaigns" | "channels" | "mini-apps" | "withdrawals", id: string) =>
      apiFetch<ModerationResult>(`/admin/queue/${kind}/${id}/approve`, { ...A, method: "POST", json: {} }),
    reject: (kind: "campaigns" | "channels" | "mini-apps" | "withdrawals", id: string, reason: string) =>
      apiFetch<ModerationResult>(`/admin/queue/${kind}/${id}/reject`, { ...A, method: "POST", json: { reason } }),
    markPaid: (id: string, txHash: string) =>
      apiFetch<ModerationResult>(`/admin/queue/withdrawals/${id}/mark-paid`, { ...A, method: "POST", json: { txHash } }),
    channels: (p: { search?: string; page?: number } = {}) => apiFetch<AdminList<AdminChannel>>(`/admin/channels${qs(p)}`, A),
    channelDetail: (id: string) => apiFetch<AdminChannelDetail>(`/admin/channels/${id}`, A),
    channelAction: (id: string, action: "start" | "suspend" | "resume" | "archive") =>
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
