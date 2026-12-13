export const POSTING_BOT = (import.meta.env["VITE_POSTING_BOT"] as string | undefined) || "adskinzbot";
export const LOGIN_BOT = (import.meta.env["VITE_TELEGRAM_LOGIN_BOT"] as string | undefined) || "adskinz2bot";
export const SUPPORT_TELEGRAM = (import.meta.env["VITE_SUPPORT_TELEGRAM"] as string | undefined) || "";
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
export const BUTTON_LABELS = [
  { value: "Open", label: "Ouvrir" },
  { value: "View", label: "Voir" },
  { value: "Learn more", label: "En savoir plus" },
  { value: "Join", label: "Rejoindre" },
  { value: "Play", label: "Jouer" },
  { value: "Shop now", label: "Acheter maintenant" },
  { value: "Download", label: "Télécharger" },
  { value: "Get started", label: "Commencer" },
  { value: "Sign up", label: "S'inscrire" },
  { value: "Try now", label: "Essayer" },
  { value: "Claim now", label: "Réclamer" },
  { value: "Watch", label: "Regarder" },
  { value: "Read more", label: "Lire la suite" },
  { value: "Subscribe", label: "S'abonner" },
  { value: "Install", label: "Installer" },
  { value: "Buy now", label: "Acheter" },
  { value: "Get offer", label: "Voir l'offre" },
  { value: "Continue", label: "Continuer" },
  { value: "Explore", label: "Explorer" },
  { value: "Discover", label: "Découvrir" },
  { value: "Register", label: "S'enregistrer" },
  { value: "Book now", label: "Réserver" },
  { value: "Order now", label: "Commander" },
  { value: "Start now", label: "Démarrer" },
  { value: "Visit", label: "Visiter" },
  { value: "Connect wallet", label: "Connecter le wallet" },
  { value: "Claim airdrop", label: "Réclamer l'airdrop" },
  { value: "Join channel", label: "Rejoindre la chaîne" },
  { value: "Enter app", label: "Ouvrir l'app" },
  { value: "Unlock", label: "Débloquer" },
  { value: "Get bonus", label: "Obtenir le bonus" },
] as const;

// Une campagne ne cible qu'UNE langue à la fois côté backend (ou "all" pour
// toutes) : jamais un tableau. Liste alignée sur AD_LANGUAGES.
export const LANGUAGES = [
  { code: "all", label: "Toutes les langues" },
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
  { code: "ru", label: "Русский" },
  { code: "zh", label: "中文" },
  { code: "es", label: "Español" },
  { code: "pt", label: "Português" },
  { code: "ar", label: "العربية" },
  { code: "hi", label: "हिन्दी" },
  { code: "id", label: "Bahasa Indonesia" },
  { code: "tr", label: "Türkçe" },
  { code: "uk", label: "Українська" },
] as const;

// Une seule catégorie à la fois côté backend (ou aucune = toutes, recommandé
// pour la portée). Codes alignés exactement sur CHANNEL_CATEGORIES.
export const CATEGORIES = [
  { code: "news_media", label: "Actualités" },
  { code: "entertainment", label: "Divertissement" },
  { code: "movies_tv", label: "Films et séries" },
  { code: "music", label: "Musique" },
  { code: "gaming", label: "Gaming" },
  { code: "tech", label: "Tech" },
  { code: "crypto_finance", label: "Crypto / Finance" },
  { code: "business", label: "Business" },
  { code: "education", label: "Formation" },
  { code: "science", label: "Science" },
  { code: "sports", label: "Sport" },
  { code: "health_fitness", label: "Santé et forme" },
  { code: "beauty_fashion", label: "Beauté et mode" },
  { code: "food", label: "Cuisine" },
  { code: "travel", label: "Voyage" },
  { code: "art_design", label: "Art et design" },
  { code: "photography", label: "Photographie" },
  { code: "books_literature", label: "Livres et littérature" },
  { code: "humor_memes", label: "Humour et mèmes" },
  { code: "lifestyle", label: "Style de vie" },
  { code: "family_kids", label: "Famille et enfants" },
  { code: "spirituality", label: "Spiritualité" },
  { code: "politics", label: "Politique" },
  { code: "automotive", label: "Automobile" },
  { code: "real_estate", label: "Immobilier" },
  { code: "adult", label: "Adulte" },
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
