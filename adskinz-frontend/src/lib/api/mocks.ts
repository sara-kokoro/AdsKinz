// Mock backend. Only src/lib/api/endpoints.ts imports this file.
import { ApiError } from "./client";
import type {
  AdvertiserStats, AuthTokens, Campaign, Channel, ChannelStats, Creative, Deposit, LedgerEntry, MiniApp,
  Mode, Notification, PublisherStats, Referrals, User, Wallet, Withdrawal,
} from "./types";

type MockLedgerEntry = { id: string; kind: string; label: string; amount: number; createdAt: string };
type MockDeposit = { id: string; method: "crypto" | "mobile_money"; network: string | null; amount: number; status: "awaiting_confirmation" | "confirmed"; createdAt: string };
type MockWithdrawal = { id: string; amount: number; address: string; status: "pending" | "approved" | "paid" | "rejected"; createdAt: string };
const toLedgerEntry = (e: MockLedgerEntry): LedgerEntry => ({
  id: e.id, type: e.kind, wallet: e.kind === "withdrawal" || e.kind === "campaign_funding" || e.kind === "premium" ? "deposited" : "earned",
  amount: e.amount, amountFcfa: null, balanceAfter: null, description: e.label, createdAt: e.createdAt,
});
const toDeposit = (dep: MockDeposit): Deposit => ({
  id: dep.id, network: dep.network ?? "ton", networkLabel: dep.method === "mobile_money" ? "Mobile Money" : (dep.network ?? "Crypto").toUpperCase(),
  amount: dep.amount, grossAmount: dep.amount, fee: 0, status: dep.status, txHash: null, address: null, memo: null,
  createdAt: dep.createdAt, confirmedAt: dep.status === "confirmed" ? dep.createdAt : null,
});
const toWithdrawal = (w: MockWithdrawal): Withdrawal => ({
  id: w.id, amount: w.amount, address: w.address, memo: null, method: "USDT TON", status: w.status,
  rejectionReason: null, txHash: null, requestedAt: w.createdAt, paidAt: w.status === "paid" ? w.createdAt : null,
});

type DB = {
  user: MockUser | null;
  pendingEmail: string | null;
  deposited: number;
  earned: number;
  held: number;
  campaigns: Campaign[];
  channels: Channel[];
  miniapps: MiniApp[];
  ledger: MockLedgerEntry[];
  deposits: MockDeposit[];
  withdrawals: MockWithdrawal[];
  notifications: Notification[];
};
const KEY = "adskinz.mockdb";
const now = () => new Date().toISOString();
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const id = () => Math.random().toString(36).slice(2, 10);

function seed(): DB {
  return {
    user: null,
    pendingEmail: null,
    deposited: 40,
    earned: 18.75,
    held: 0,
    campaigns: [
      {
        id: "c1", name: "Lancement Kinz Pay", format: "channel", status: "active",
        destinationUrl: "https://t.me/kinzpay", languages: ["fr"], categories: ["crypto"], cpm: 1.1, cpc: 0.01,
        budget: 25, spent: 9.4, impressions: 8540, clicks: 312, createdAt: ago(60),
        creatives: [
          { id: "k1", text: "<b>Kinz Pay</b> arrive 🚀\nPaie et reçois en USDT en 2 clics.", imageUrl: null, buttonLabel: "Ouvrir", active: true, impressions: 5200, clicks: 201 },
          { id: "k2", text: "Fini les frais cachés. <i>Essaie Kinz Pay.</i>", imageUrl: null, buttonLabel: "En savoir plus", active: true, impressions: 3340, clicks: 111 },
        ],
      },
      {
        id: "c2", name: "Jeu Mini App — saison 2", format: "interstitial", status: "active",
        destinationUrl: "https://t.me/minigame_bot", languages: ["fr", "en"], categories: ["gaming"], cpm: 1.4, cpc: 0.02,
        budget: 0, spent: 0, impressions: 0, clicks: 0, createdAt: ago(5),
        creatives: [{ id: "k3", text: "Nouvelle saison, nouveaux lots 🎮", imageUrl: null, buttonLabel: "Jouer", active: true, impressions: 0, clicks: 0 }],
      },
    ],
    channels: [
      { id: "ch1", title: "Crypto Afrique FR", publicLink: "https://t.me/cryptoafriquefr", language: "fr", category: "crypto", subscribers: 4210, adsPerDay: 3, status: "active", suspendReason: null, trustEndsAt: null, earned: 14.2, views: 12900, createdAt: ago(400) },
      { id: "ch2", title: "Tech Abidjan", publicLink: "https://t.me/techabidjan", language: "fr", category: "tech", subscribers: 820, adsPerDay: 1, status: "approved_not_started", suspendReason: null, trustEndsAt: null, earned: 0, views: 0, createdAt: ago(30) },
    ],
    miniapps: [],
    ledger: [
      { id: "l1", kind: "deposit", label: "Recharge USDT · TON", amount: 50, createdAt: ago(70) },
      { id: "l2", kind: "campaign_funding", label: "Campagne « Lancement Kinz Pay »", amount: -25, createdAt: ago(60) },
      { id: "l3", kind: "earning", label: "Gains · Crypto Afrique FR", amount: 14.2, createdAt: ago(10) },
      { id: "l4", kind: "referral", label: "Bonus de parrainage", amount: 4.55, createdAt: ago(3) },
    ],
    deposits: [{ id: "d1", method: "crypto", network: "ton", amount: 50, status: "confirmed", createdAt: ago(70) }],
    withdrawals: [],
    notifications: [
      { id: "n1", title: "Chaîne validée", body: "« Tech Abidjan » est validée. Clique sur Démarrer pour recevoir des annonces.", read: false, createdAt: ago(2) },
      { id: "n2", title: "Campagne sans budget", body: "« Jeu Mini App — saison 2 » attend du budget pour diffuser.", read: false, createdAt: ago(5) },
    ],
  };
}

let db: DB | null = null;
function load(): DB {
  if (db) return db;
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
    db = raw ? (JSON.parse(raw) as DB) : seed();
  } catch {
    db = seed();
  }
  return db;
}
function save() {
  if (typeof window !== "undefined" && db) window.localStorage.setItem(KEY, JSON.stringify(db));
}
async function delay<T>(fn: () => T): Promise<T> {
  await new Promise((r) => setTimeout(r, 300 + Math.random() * 500));
  const out = fn();
  save();
  return structuredClone(out);
}
const tokens = (role: Mode | null, isNew = false): AuthTokens => ({
  access_token: "mock-access", refresh_token: "mock-refresh", expires_in: 3600, token_type: "bearer", role, is_new: isNew,
});
function wallet(d: DB): Wallet {
  const withdrawable = Math.max(0, d.earned - d.held);
  const campaignsBudget = d.campaigns.reduce((sum, c) => sum + Math.max(0, c.budget - c.spent), 0);
  return {
    deposited: d.deposited, earned: d.earned, held: d.held, total: d.deposited + d.earned, withdrawable,
    campaignsBudget, lifetimeSpend: d.campaigns.reduce((s, c) => s + c.spent, 0), lifetimeEarnings: d.earned,
    fcfa: 0, lowBalance: d.deposited + d.earned < campaignsBudget * 0.1, lowBalanceThreshold: campaignsBudget * 0.1,
    minWithdrawalUsd: 50, minExchangeUsd: 5, exchangeEnabled: false, mobileMoneyEnabled: false, btcEnabled: false,
    rates: { depositFcfaPerUsdt: 620, withdrawFcfaPerUsdt: 512, updatedAt: now() },
  };
}
function spend(d: DB, amount: number) {
  if (d.deposited + d.earned - d.held < amount) throw new ApiError(400, "insufficient_balance", "Insufficient balance");
  const fromDep = Math.min(d.deposited, amount);
  d.deposited -= fromDep;
  d.earned -= amount - fromDep;
}
// Le statut Premium et le code de parrainage ne font plus partie du type
// `User` public (ils viennent de AdvertiserStats.isPremium et de
// /advertiser|publisher/referrals côté vrai backend) : on les garde ici,
// à part, uniquement pour le fonctionnement interne des mocks.
type MockUser = User & { plan: "free" | "premium"; referralCode: string };
function requireUser(d: DB): MockUser {
  if (!d.user) throw new ApiError(401, "unauthorized", "Not authenticated");
  return d.user;
}
function newUser(partial: Partial<MockUser>): MockUser {
  return {
    id: id(), displayName: "Djame", email: null, emailVerified: false, telegramUsername: null, avatarUrl: null,
    activeMode: "advertiser", plan: "free", referralCode: "KINZ" + id().slice(0, 4).toUpperCase(), hasPassword: false, ...partial,
  };
}
const findCampaign = (d: DB, cid: string) => {
  const c = d.campaigns.find((x) => x.id === cid);
  if (!c) throw new ApiError(404, "not_found", "Campaign not found");
  return c;
};
const findChannel = (d: DB, cid: string) => {
  const c = d.channels.find((x) => x.id === cid);
  if (!c) throw new ApiError(404, "not_found", "Channel not found");
  return c;
};

export const mocks = {
  register: (b: { email: string; password: string; display_name: string; role: Mode }) =>
    delay(() => {
      const d = load();
      d.user = newUser({ email: b.email, displayName: b.display_name, activeMode: b.role, hasPassword: true });
      d.pendingEmail = b.email;
      return { email: b.email };
    }),
  verifyEmail: (b: { email: string; code: string }) =>
    delay(() => {
      const d = load();
      if (b.code !== "123456") throw new ApiError(400, "invalid_code", "Invalid code");
      d.user ??= newUser({ email: b.email, hasPassword: true });
      d.user.emailVerified = true;
      return tokens(d.user.activeMode);
    }),
  resendCode: () => delay(() => ({ ok: true })),
  login: (b: { email: string; password: string }) =>
    delay(() => {
      const d = load();
      if (b.password.length < 8) throw new ApiError(401, "invalid_credentials", "Invalid credentials");
      d.user = d.user?.email === b.email ? d.user : newUser({ email: b.email, emailVerified: true, hasPassword: true, displayName: b.email.split("@")[0] ?? "Moi" });
      return tokens(d.user.activeMode);
    }),
  telegram: (b: Record<string, string | number>) =>
    delay(() => {
      const d = load();
      const role = b["role"] === "advertiser" || b["role"] === "publisher" ? (b["role"] as Mode) : null;
      const isNew = !d.user;
      if (isNew && !role) throw new ApiError(409, "role_required", "Role required");
      d.user ??= newUser({ telegramUsername: String(b["username"] ?? "djame"), displayName: String(b["first_name"] ?? "Djame"), activeMode: role ?? "advertiser" });
      return tokens(d.user.activeMode, isNew);
    }),
  me: () => delay(() => requireUser(load())),
  updateMe: (b: { display_name?: string; active_mode?: Mode }) =>
    delay(() => {
      const u = requireUser(load());
      if (b.display_name) u.displayName = b.display_name;
      if (b.active_mode) u.activeMode = b.active_mode;
      return u;
    }),
  changePassword: (b: { new_password: string }) =>
    delay(() => {
      if (b.new_password.length < 8) throw new ApiError(422, "validation_error", "Too short");
      requireUser(load()).hasPassword = true;
      return { ok: true };
    }),
  logout: () => {
    const d = load();
    d.user = null;
    save();
  },

  wallet: () => delay(() => wallet(load())),
  ledger: () => delay(() => {
    const items = [...load().ledger].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(toLedgerEntry);
    return { items, total: items.length };
  }),
  deposits: () => delay(() => {
    const items = load().deposits.map(toDeposit);
    return { items, total: items.length, balance: load().deposited };
  }),
  withdrawals: () => delay(() => {
    const d = load();
    const items = d.withdrawals.map(toWithdrawal);
    return { items, total: items.length, availableBalance: wallet(d).withdrawable, heldBalance: d.held, minimum: 50, eligible: true };
  }),
  depositAddress: (network: string) =>
    delay(() => {
      const address =
        network === "btc" ? "bc1qkinz7d4x0m3h2l8w9v6t5r4e3q2p1o0n9m8l7k"
        : network === "trc20" ? "TKinzAds8sQ3m2nP5vL7xW9yR4tH6jF1dC"
        : network === "bnb" ? "0x7A1e3b5C9d2F4a6B8c0D1e3F5a7B9c1D3e5F7a9B"
        : "UQAdsKinz_9xY3mP7nL2vW8tR5qH1jF6dC4bA0zE";
      const memo = network === "ton" ? "AK-48213" : null;
      return {
        network, asset: "USDT" as const, label: network.toUpperCase(), address, memo, memo_required: network === "ton",
        qr_payload: address, min_deposit: network === "trc20" ? 10 : network === "btc" ? 20 : 1,
        fee_usdt: 0, fee_note: null, confirmations_required: network === "ton" ? 1 : 12,
        warning: "Dépôt simulé (mode démonstration).",
      };
    }),
  mobileMoneyDeposit: (b: { amount_fcfa: number; country: string; phone: string }) =>
    delay(() => {
      const d = load();
      const usd = b.amount_fcfa / 600;
      const dep: MockDeposit = { id: id(), method: "mobile_money", network: null, amount: usd, status: "confirmed", createdAt: now() };
      d.deposits.unshift(dep);
      d.deposited += usd;
      d.ledger.unshift({ id: id(), kind: "deposit", label: `Recharge Mobile Money · ${b.country}`, amount: usd, createdAt: now() });
      return toDeposit(dep);
    }),
  exchangeQuote: (usd: number) => delay(() => ({ rate: 600, feePercent: 2, usd, fcfa: Math.floor(usd * 600 * 0.98) })),
  withdraw: (b: { amount: number; address: string; memo?: string }) =>
    delay(() => {
      const d = load();
      if (b.amount < 50) throw new ApiError(400, "amount_too_low", "Minimum withdrawal is $50.00.");
      if (b.amount > wallet(d).withdrawable) throw new ApiError(400, "insufficient_balance", "Insufficient balance");
      d.held += b.amount;
      const w: MockWithdrawal = { id: id(), amount: b.amount, address: b.address, status: "pending", createdAt: now() };
      d.withdrawals.unshift(w);
      d.ledger.unshift({ id: id(), kind: "withdrawal", label: "Retrait USDT TON", amount: -b.amount, createdAt: now() });
      return toWithdrawal(w);
    }),

  campaigns: () => delay(() => { const items = load().campaigns; return { items, total: items.length }; }),
  campaign: (cid: string) => delay(() => findCampaign(load(), cid)),
  createCampaign: (b: {
    name: string; format: Campaign["format"]; language: string; category: string | null;
    cpm?: number; cpc?: number;
    creatives: { copy: string; buttonLabel: string; destinationUrl: string; imageUrl: string | null; title?: string }[];
  }) =>
    delay(() => {
      const d = load();
      const first = b.creatives[0];
      const c: Campaign = {
        id: id(), name: b.name, format: b.format, status: "active",
        language: b.language, category: b.category, rejectionReason: null,
        destinationUrl: first?.destinationUrl ?? null, cpm: b.cpm ?? 2, cpc: b.cpc ?? 0.05,
        budget: 0, spent: 0, impressions: 0, clicks: 0, createdAt: now(),
        creatives: b.creatives.map((k) => ({
          id: id(), copy: k.copy, title: k.title ?? null, brandName: null, destinationUrl: k.destinationUrl,
          imageUrl: k.imageUrl, buttonLabel: k.buttonLabel, isActive: true, aiGenerated: false, served: 0, clicks: 0, ctr: 0,
        })),
      };
      d.campaigns.unshift(c);
      return c;
    }),
  fundCampaign: (cid: string, amount: number) =>
    delay(() => {
      const d = load();
      if (amount < 3) throw new ApiError(400, "amount_too_low", "Minimum is $3");
      const c = findCampaign(d, cid);
      spend(d, amount);
      c.budget += amount;
      d.ledger.unshift({ id: id(), kind: "campaign_funding", label: `Campagne « ${c.name} »`, amount: -amount, createdAt: now() });
      return c;
    }),
  setCampaignStatus: (cid: string, status: Campaign["status"]) =>
    delay(() => {
      const d = load();
      const c = findCampaign(d, cid);
      if (status === "stopped" && c.status !== "stopped") {
        const rest = c.budget - c.spent;
        if (rest > 0) {
          d.deposited += rest;
          c.budget = c.spent;
          d.ledger.unshift({ id: id(), kind: "campaign_refund", label: `Remboursement « ${c.name} »`, amount: rest, createdAt: now() });
        }
      }
      c.status = status;
      return c;
    }),
  addCreative: (cid: string, b: { copy: string; buttonLabel: string; destinationUrl: string; imageUrl: string | null }) =>
    delay(() => {
      const c = findCampaign(load(), cid);
      if (c.creatives.length >= 6) throw new ApiError(400, "validation_error", "Max 6 creatives");
      const k: Creative = { id: id(), title: null, brandName: null, isActive: true, aiGenerated: false, served: 0, clicks: 0, ctr: 0, ...b };
      c.creatives.push(k);
      return k;
    }),
  updateCreative: (cid: string, kid: string, b: { isActive: boolean }) =>
    delay(() => {
      const k = findCampaign(load(), cid).creatives.find((x) => x.id === kid);
      if (!k) throw new ApiError(404, "not_found", "Creative not found");
      k.isActive = b.isActive;
      return k;
    }),
  deleteCreative: (cid: string, kid: string) =>
    delay(() => {
      const c = findCampaign(load(), cid);
      c.creatives = c.creatives.filter((x) => x.id !== kid);
      return { ok: true };
    }),
  generateText: (b: { prompt: string }) =>
    delay(() => ({
      text: `<b>${b.prompt.slice(0, 40) || "Ton offre"}</b> 🚀\nRejoins des milliers d'utilisateurs Telegram. <i>Offre limitée.</i>`,
    })),

  channels: () => delay(() => { const items = load().channels; return { items, total: items.length }; }),
  channel: (cid: string) => delay(() => findChannel(load(), cid)),
  channelStats: (cid: string) =>
    delay((): ChannelStats => {
      const c = findChannel(load(), cid);
      const base = c.views / 14;
      return {
        days: Array.from({ length: 14 }, (_, i) => {
          const v = Math.round(base * (0.6 + ((i * 37) % 10) / 12));
          return { date: new Date(Date.now() - (13 - i) * 86400_000).toISOString(), views: v, earned: (v / 1000) * 1.1 * 0.55 };
        }),
      };
    }),
  createChannel: (b: { publicLink: string; title: string; language: string; category: string; adsPerDay: number }) =>
    delay(() => {
      const d = load();
      if (b.publicLink.includes("small")) throw new ApiError(400, "not_enough_subscribers", "Not enough subscribers");
      if (b.publicLink.includes("nobot")) throw new ApiError(400, "bot_not_admin", "Bot not admin");
      const c: Channel = {
        ...b, id: id(), subscribers: 1240, status: "pending_moderation", suspendReason: null, trustEndsAt: null,
        earned: 0, views: 0, createdAt: now(),
      };
      d.channels.unshift(c);
      return c;
    }),
  startChannel: (cid: string) =>
    delay(() => {
      const c = findChannel(load(), cid);
      c.status = "building_trust";
      c.trustEndsAt = new Date(Date.now() + 72 * 3600_000).toISOString();
      return c;
    }),
  setChannelPaused: (cid: string, paused: boolean) =>
    delay(() => {
      const c = findChannel(load(), cid);
      c.status = paused ? "paused" : "active";
      return c;
    }),
  updateChannel: (cid: string, b: { adsPerDay: number }) =>
    delay(() => {
      const c = findChannel(load(), cid);
      c.adsPerDay = b.adsPerDay;
      return c;
    }),

  miniapps: () => delay(() => { const items = load().miniapps; return { items, total: items.length }; }),
  miniapp: (mid: string) =>
    delay(() => {
      const m = load().miniapps.find((x) => x.id === mid);
      if (!m) throw new ApiError(404, "not_found", "Mini App not found");
      return m;
    }),
  createMiniapp: (b: { name: string; url: string }) =>
    delay(() => {
      const m: MiniApp = { ...b, id: id(), sdkKey: "kz_live_" + id() + id(), status: "active", impressions: 0, earned: 0, createdAt: now() };
      load().miniapps.unshift(m);
      return m;
    }),

  advertiserStats: () =>
    delay((): AdvertiserStats => {
      const d = load();
      const impressions = d.campaigns.reduce((s, c) => s + c.impressions, 0);
      const clicks = d.campaigns.reduce((s, c) => s + c.clicks, 0);
      return {
        balance: d.deposited + d.earned,
        activeBudget: d.campaigns.reduce((s, c) => s + Math.max(0, c.budget - c.spent), 0),
        totalImpressions: impressions,
        impressionsMonth: impressions,
        clicks30: clicks,
        ctr: impressions ? clicks / impressions : 0,
        spend: d.campaigns.reduce((s, c) => s + c.spent, 0),
        activeCampaigns: d.campaigns.filter((c) => c.status === "active").length,
        pendingCampaigns: 0,
        daily: [],
        isPremium: requireUser(d).plan === "premium",
        premiumExpiresAt: null,
        premiumAutoRenew: false,
        premiumMonthlyPrice: 9.99,
      };
    }),
  publisherStats: () =>
    delay((): PublisherStats => {
      const d = load();
      return {
        availableBalance: Math.max(0, d.earned - d.held),
        heldBalance: d.held,
        lifetimeEarnings: d.channels.reduce((s, c) => s + c.earned, 0),
        impressions30: d.channels.reduce((s, c) => s + c.views, 0),
        clicks30: 0,
        activeChannels: d.channels.filter((c) => c.status === "active").length,
        activeMiniApps: d.miniapps.filter((a) => a.status === "active").length,
        daily: [],
      };
    }),
  notifications: () => delay(() => load().notifications),
  markNotificationsRead: () =>
    delay(() => {
      load().notifications.forEach((n) => (n.read = true));
      return { ok: true };
    }),
  referrals: () =>
    delay((): Referrals => {
      const code = requireUser(load()).referralCode;
      return { code, link: `${window.location.origin}/login?ref=${code}`, referredCount: 3, totalEarned: 4.55, commissionRate: 0.05 };
    }),
  buyPremium: () =>
    delay(() => {
      const d = load();
      spend(d, 9.99);
      requireUser(d).plan = "premium";
      d.ledger.unshift({ id: id(), kind: "premium", label: "Abonnement Premium", amount: -9.99, createdAt: now() });
      return { ok: true };
    }),
};
