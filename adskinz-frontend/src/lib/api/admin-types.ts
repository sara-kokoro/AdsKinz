// Formes renvoyées par /admin/* (backend : app/schemas/admin.py).
export type AdminSession = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  email: string;
  admin_id: string;
};

export type AdminOverview = {
  pendingCampaigns: number;
  pendingChannels: number;
  pendingMiniApps: number;
  pendingWithdrawals: number;
  openAnomalies: number;
  activeCampaigns: number;
  activeChannels: number;
  advertisers: number;
  publishers: number;
  balanceOwedToPublishers: number;
  commissionToday: number;
};

export type QueueCampaign = {
  id: string; name: string; advertiser: string; advertiserId: string; format: string; language: string;
  cpm: number; budget: number; copy: string; buttonLabel: string; destinationUrl: string;
  imageUrl: string | null; submittedAt: string | null; isEdit: boolean;
};
export type QueueChannel = {
  id: string; name: string; publisher: string; publisherId: string; language: string; subscribers: number;
  publicLink: string | null; privateLink: string | null; adminUsername: string | null; maxAdsPerDay: number;
  botAdminVerified: boolean; submittedAt: string | null; category: string | null; categorySource: string | null;
};
export type QueueMiniApp = {
  id: string; name: string; publisher: string; publisherId: string; url: string; formats: string[]; submittedAt: string | null;
};
export type QueueWithdrawal = {
  id: string; publisher: string; publisherId: string; amount: number; address: string; memo: string | null;
  method: string; availableBalance: number; lifetimeEarnings: number; requestedAt: string | null;
};
export type QueueResponse<T> = { items: T[]; total: number; counts: Record<string, number> };
export type ModerationResult = { id: string; status: string; message: string; reason: string | null };

export type AdminChannel = {
  id: string; name: string; status: string; publisherEmail: string | null; publisherId: string; subscribers: number;
  publicLink: string | null; telegramUsername: string | null; lifetimeEarnings: number; createdAt: string | null;
  category: string | null; categorySource: string | null;
};
export type AdminUser = {
  id: string; email: string | null; displayName: string | null; telegramUsername: string | null;
  role: "advertiser" | "publisher"; isBlocked: boolean; blockedReason: string | null;
  balance: number; lifetimeValue: number; createdAt: string | null;
};
export type AdminList<T> = { items: T[]; total: number };

export type FinancePeriod = "today" | "week" | "month" | "year";
export type FinanceTop = { id: string; label: string; amount: number; secondary: string | null };
export type Finances = {
  period: string; periodStart: string; periodEnd: string;
  grossRevenue: number; commission: number; publisherShare: number; depositsTotal: number;
  withdrawalsPaid: number; withdrawalsPending: number; advertiserBalances: number; publisherLiabilities: number;
  netTreasury: number; impressions: number; clicks: number; activeCampaigns: number; activeChannels: number;
  series: { date: string; gross: number; commission: number; payouts: number }[];
  topAdvertisers: FinanceTop[]; topPublishers: FinanceTop[];
};
export type Anomaly = {
  id: string; kind: string; subject: string; subjectId: string | null; reason: string; score: number;
  details: Record<string, unknown> | null; resolved: boolean; detectedAt: string | null;
};
export type AuditEntry = {
  id: string; actor: string; action: string; target: string | null; targetType: string | null;
  targetId: string | null; details: Record<string, unknown> | null; createdAt: string | null;
};

export type AdminChannelDetail = AdminChannel & {
  description: string | null; privateLink: string | null; adminUsername: string | null; declaredLanguage: string | null;
  maxAdsPerDay: number; botAdminVerified: boolean; startedAt: string | null; telegramChatId: number | null;
  botAdminCheckedAt: string | null; subscribersUpdatedAt: string | null; rejectionReason: string | null;
  approvedAt: string | null; suspendedAt: string | null; archivedAt: string | null; lastAdPostedAt: string | null;
  preferredSlots: Record<string, number[]> | null;
};
