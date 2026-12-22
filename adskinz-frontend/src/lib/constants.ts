import { getLang, t } from "@/i18n";

export const POSTING_BOT = (import.meta.env["VITE_POSTING_BOT"] as string | undefined) || "adskinzbot";
export const LOGIN_BOT = (import.meta.env["VITE_TELEGRAM_LOGIN_BOT"] as string | undefined) || "adskinz2bot";
export const SUPPORT_TELEGRAM = (import.meta.env["VITE_SUPPORT_TELEGRAM"] as string | undefined) || "@kingcey";
export const SUPPORT_EMAIL = (import.meta.env["VITE_SUPPORT_EMAIL"] as string | undefined) || "";

export const LIMITS = {
  minChannelSubscribers: 500,
  minCampaignTopUp: 3,
  minAdTextLength: 10,
  maxCreatives: 6,
  trustHours: 72,
  maxAdsPerDay: 3,
  publisherShare: 0.55,
} as const;

// Valeur envoyée au backend (en anglais) à gauche, ce qui s'affiche à
// droite : le backend rejette tout libellé hors de cette liste fermée.
const BUTTON_SPEC: readonly (readonly [string, string])[] = [
  ["Open", "Ouvrir"],
  ["View", "Voir"],
  ["Learn more", "En savoir plus"],
  ["Join", "Rejoindre"],
  ["Play", "Jouer"],
  ["Shop now", "Acheter maintenant"],
  ["Download", "Télécharger"],
  ["Get started", "Commencer"],
  ["Sign up", "S'inscrire"],
  ["Try now", "Essayer"],
  ["Claim now", "Réclamer"],
  ["Watch", "Regarder"],
  ["Read more", "Lire la suite"],
  ["Subscribe", "S'abonner"],
  ["Install", "Installer"],
  ["Buy now", "Acheter"],
  ["Get offer", "Voir l'offre"],
  ["Continue", "Continuer"],
  ["Explore", "Explorer"],
  ["Discover", "Découvrir"],
  ["Register", "S'enregistrer"],
  ["Book now", "Réserver"],
  ["Order now", "Commander"],
  ["Start now", "Démarrer"],
  ["Visit", "Visiter"],
  ["Connect wallet", "Connecter le wallet"],
  ["Claim airdrop", "Réclamer l'airdrop"],
  ["Join channel", "Rejoindre la chaîne"],
  ["Enter app", "Ouvrir l'app"],
  ["Unlock", "Débloquer"],
  ["Get bonus", "Obtenir le bonus"],
];
export const BUTTON_LABELS = BUTTON_SPEC.map(([value, fr]) => ({
  value,
  // Interface française : libellé traduit ; sinon la valeur anglaise elle-même.
  get label() { return getLang() === "fr" ? fr : value; },
}));

// Une campagne ne cible qu'UNE langue à la fois côté backend (ou "all" pour
// toutes) : jamais un tableau. Liste alignée sur AD_LANGUAGES.
const LANGUAGE_SPEC: readonly (readonly [string, string])[] = [
  ["fr", "Français"],
  ["en", "English"],
  ["ru", "Русский"],
  ["zh", "中文"],
  ["es", "Español"],
  ["pt", "Português"],
  ["ar", "العربية"],
  ["hi", "हिन्दी"],
  ["id", "Bahasa Indonesia"],
  ["tr", "Türkçe"],
  ["uk", "Українська"],
];
export const LANGUAGES = [
  { code: "all", get label() { return t("camp.allLanguages"); } },
  ...LANGUAGE_SPEC.map(([code, label]) => ({ code, label })),
];

// Une seule catégorie à la fois côté backend (ou aucune = toutes, recommandé
// pour la portée). Codes alignés exactement sur CHANNEL_CATEGORIES.
const CATEGORY_SPEC: readonly (readonly [string, string, string])[] = [
  ["news_media", "Actualités", "News & media"],
  ["entertainment", "Divertissement", "Entertainment"],
  ["movies_tv", "Films et séries", "Movies & TV"],
  ["music", "Musique", "Music"],
  ["gaming", "Gaming", "Gaming"],
  ["tech", "Tech", "Tech"],
  ["crypto_finance", "Crypto / Finance", "Crypto / Finance"],
  ["business", "Business", "Business"],
  ["education", "Formation", "Education"],
  ["science", "Science", "Science"],
  ["sports", "Sport", "Sports"],
  ["health_fitness", "Santé et forme", "Health & fitness"],
  ["beauty_fashion", "Beauté et mode", "Beauty & fashion"],
  ["food", "Cuisine", "Food"],
  ["travel", "Voyage", "Travel"],
  ["art_design", "Art et design", "Art & design"],
  ["photography", "Photographie", "Photography"],
  ["books_literature", "Livres et littérature", "Books & literature"],
  ["humor_memes", "Humour et mèmes", "Humor & memes"],
  ["lifestyle", "Style de vie", "Lifestyle"],
  ["family_kids", "Famille et enfants", "Family & kids"],
  ["spirituality", "Spiritualité", "Spirituality"],
  ["politics", "Politique", "Politics"],
  ["automotive", "Automobile", "Automotive"],
  ["real_estate", "Immobilier", "Real estate"],
  ["adult", "Adulte", "Adult"],
  ["other", "Autre", "Other"],
];
export const CATEGORIES = CATEGORY_SPEC.map(([code, fr, en]) => ({
  code,
  get label() { return getLang() === "fr" ? fr : en; },
}));

export const CRYPTO_NETWORKS = [
  { id: "ton", label: "USDT · TON", asset: "USDT", min: 5 },
  { id: "trc20", label: "USDT · TRC20", asset: "USDT", min: 10 },
  { id: "bnb", label: "USDT · BEP20 (BNB Smart Chain)", asset: "USDT", min: 5 },
  { id: "btc", label: "Bitcoin", asset: "BTC", min: 20 },
] as const;
export type NetworkId = (typeof CRYPTO_NETWORKS)[number]["id"];

export const categoryLabel = (code: string) => CATEGORIES.find((c) => c.code === code)?.label ?? code;
export const languageLabel = (code: string) => LANGUAGES.find((c) => c.code === code)?.label ?? code;
