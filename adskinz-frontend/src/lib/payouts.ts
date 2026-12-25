export type Country = { code: string; fr: string; en: string; dial: string; ops: string[] };

export const COUNTRIES: Country[] = [
  {"code": "TG", "fr": "Togo", "en": "Togo", "dial": "228", "ops": ["mixx", "moov", "ecobank"]},
  {"code": "BJ", "fr": "Bénin", "en": "Benin", "dial": "229", "ops": ["mtn", "moov", "celtiis"]},
  {"code": "BF", "fr": "Burkina Faso", "en": "Burkina Faso", "dial": "226", "ops": ["orange", "moov", "wave"]},
  {"code": "GN", "fr": "Guinée", "en": "Guinea", "dial": "224", "ops": ["mtn"]},
  {"code": "KE", "fr": "Kenya", "en": "Kenya", "dial": "254", "ops": ["airtel", "mpesa"]},
  {"code": "ML", "fr": "Mali", "en": "Mali", "dial": "223", "ops": ["moov", "orange"]},
  {"code": "UG", "fr": "Ouganda", "en": "Uganda", "dial": "256", "ops": ["mtn", "airtel"]},
  {"code": "GH", "fr": "Ghana", "en": "Ghana", "dial": "233", "ops": ["airtel", "mtn", "telecel"]},
  {"code": "TD", "fr": "Tchad", "en": "Chad", "dial": "235", "ops": ["moov"]},
  {"code": "NE", "fr": "Niger", "en": "Niger", "dial": "227", "ops": ["moov", "airtel", "amana"]},
  {"code": "GA", "fr": "Gabon", "en": "Gabon", "dial": "241", "ops": ["airtel", "moov"]},
  {"code": "CD", "fr": "RD Congo", "en": "DR Congo", "dial": "243", "ops": ["airtel", "orange", "mpesa"]},
  {"code": "CM", "fr": "Cameroun", "en": "Cameroon", "dial": "237", "ops": ["orange", "mtn"]},
  {"code": "SN", "fr": "Sénégal", "en": "Senegal", "dial": "221", "ops": ["orange", "wave"]},
  {"code": "CI", "fr": "Côte d'Ivoire", "en": "Ivory Coast", "dial": "225", "ops": ["moov", "mtn", "wave", "orange"]},
  {"code": "CG", "fr": "Congo-Brazzaville", "en": "Congo-Brazzaville", "dial": "242", "ops": ["mtn"]},
];

export const OPERATORS: Record<string, string> = {"mixx": "Mixx By Yas", "moov": "Moov Money", "ecobank": "Ecobank Xpress", "mtn": "MTN", "celtiis": "Celtiis", "orange": "Orange Money", "wave": "Wave", "airtel": "Airtel", "mpesa": "M-Pesa", "telecel": "Telecel", "amana": "Amana"};
export const FCFA_COUNTRIES = ["TG", "BJ", "BF", "ML", "NE", "SN", "CI", "TD", "GA", "CM", "CG"];
export const flag = (code: string) => String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)));
