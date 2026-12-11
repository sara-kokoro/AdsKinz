export const POSTING_BOT = (import.meta.env["VITE_POSTING_BOT"] as string | undefined) || "adskinzbot";
export const LOGIN_BOT = (import.meta.env["VITE_TELEGRAM_LOGIN_BOT"] as string | undefined) || "adskinz2bot";
export const SUPPORT_TELEGRAM = (import.meta.env["VITE_SUPPORT_TELEGRAM"] as string | undefined) || "";
export const SUPPORT_EMAIL = (import.meta.env["VITE_SUPPORT_EMAIL"] as string | undefined) || "";

export const LIMITS = {
  minChannelSubscribers: 500,
  minCampaignTopUp: 10,
  maxCreatives: 6,
  trustHours: 72,
  maxAdsPerDay: 3,
  publisherShare: 0.55,
} as const;

export const BUTTON_LABELS = [
  "Ouvrir",
  "En savoir plus",
  "S'inscrire",
  "Rejoindre",
  "Jouer",
  "Acheter",
  "Télécharger",
] as const;

export const LANGUAGES = [
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
  { code: "ar", label: "العربية" },
  { code: "pt", label: "Português" },
  { code: "es", label: "Español" },
] as const;

export const CATEGORIES = [
  { code: "crypto", label: "Crypto / Finance" },
  { code: "gaming", label: "Gaming" },
  { code: "news", label: "Actualités" },
  { code: "ecommerce", label: "E-commerce" },
  { code: "education", label: "Formation" },
  { code: "entertainment", label: "Divertissement" },
  { code: "tech", label: "Tech" },
  { code: "other", label: "Autre" },
] as const;

export const CRYPTO_NETWORKS = [
  { id: "ton", label: "USDT · TON", asset: "USDT", min: 5 },
  { id: "trc20", label: "USDT · TRC20", asset: "USDT", min: 10 },
  { id: "bnb", label: "USDT · BEP20 (BNB Smart Chain)", asset: "USDT", min: 5 },
  { id: "btc", label: "Bitcoin", asset: "BTC", min: 20 },
] as const;
export type NetworkId = (typeof CRYPTO_NETWORKS)[number]["id"];

export const categoryLabel = (code: string) => CATEGORIES.find((c) => c.code === code)?.label ?? code;
export const languageLabel = (code: string) => LANGUAGES.find((c) => c.code === code)?.label ?? code;
