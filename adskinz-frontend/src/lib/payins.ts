// Pays et opérateurs des DÉPÔTS Mobile Money (les retraits utilisent lib/payouts).
// Doit rester identique à COUNTRIES dans le backend (momo_service.py).
import type { Country } from "@/lib/payouts";

const c = (code: string, fr: string, en: string, dial: string, ops: string[]): Country => ({ code, fr, en, dial, ops });

export const PAYIN_COUNTRIES: Country[] = [
  c("SN", "Sénégal", "Senegal", "221", ["Orange Money", "Free Money", "Wave", "Expresso", "Wizall"]),
  c("TG", "Togo", "Togo", "228", ["T-Money", "Moov Money"]),
  c("BJ", "Bénin", "Benin", "229", ["MTN", "Moov Money"]),
  c("BF", "Burkina Faso", "Burkina Faso", "226", ["Orange Money", "Moov Money"]),
  c("ML", "Mali", "Mali", "223", ["Orange Money", "Moov Money"]),
  c("CM", "Cameroun", "Cameroon", "237", ["Orange Money", "MTN"]),
  c("GA", "Gabon", "Gabon", "241", ["Airtel Money", "Moov Money"]),
  c("NE", "Niger", "Niger", "227", ["Airtel Money", "Amana", "Zamanicash", "Moov Money", "Nita"]),
  c("CG", "Congo-Brazzaville", "Congo-Brazzaville", "242", ["MTN Money"]),
  c("CD", "RD Congo", "DR Congo", "243", ["Airtel Money", "Orange Money", "M-Pesa", "Africell"]),
  c("GN", "Guinée-Conakry", "Guinea-Conakry", "224", ["Orange Money", "MTN", "Kulu", "Soutra Money"]),
  c("TD", "Tchad", "Chad", "235", ["Airtel Money", "Moov Money"]),
  c("GH", "Ghana", "Ghana", "233", ["Airtel", "MTN", "Telecel"]),
  c("KE", "Kenya", "Kenya", "254", ["Airtel Money", "M-Pesa"]),
  c("CF", "Centrafrique", "Central African Republic", "236", ["Orange Money"]),
  c("GW", "Guinée-Bissau", "Guinea-Bissau", "245", ["Orange Money"]),
];

// Logos présents dans public/afriq ; les autres opérateurs affichent leur initiale.
export const operatorLogo = (name: string): string | null => {
  if (name === "T-Money") return "/afriq/mixx.png";
  const key = ["orange", "moov", "mtn", "wave", "amana", "telecel", "m-pesa"].find((k) => name.toLowerCase().startsWith(k));
  return key ? `/afriq/${key.replace("-", "")}.png` : null;
};

export const currencyOf = (country: string): string =>
  ({ GH: "GHS", KE: "KES", GN: "GNF", CD: "CDF" })[country] ?? "XOF";
export const currencyLabel = (c: string) => (c === "XOF" ? "FCFA" : c);
