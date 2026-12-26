"""Pays et opérateurs des retraits mobile money (payés à la main)."""

COUNTRIES: dict[str, tuple[str, list[str]]] = {
    "TG": ("228", ["mixx", "moov", "ecobank"]),
    "BJ": ("229", ["mtn", "moov", "celtiis"]),
    "BF": ("226", ["orange", "moov", "wave"]),
    "GN": ("224", ["mtn"]),
    "KE": ("254", ["airtel", "mpesa"]),
    "ML": ("223", ["moov", "orange"]),
    "UG": ("256", ["mtn", "airtel"]),
    "GH": ("233", ["airtel", "mtn", "telecel"]),
    "TD": ("235", ["moov"]),
    "NE": ("227", ["moov", "airtel", "amana"]),
    "GA": ("241", ["airtel", "moov"]),
    "CD": ("243", ["airtel", "orange", "mpesa"]),
    "CM": ("237", ["orange", "mtn"]),
    "SN": ("221", ["orange", "wave"]),
    "CI": ("225", ["moov", "mtn", "wave", "orange"]),
    "CG": ("242", ["mtn"]),
}
OPERATORS = {"mixx": "Mixx By Yas", "moov": "Moov Money", "ecobank": "Ecobank Xpress", "mtn": "MTN", "celtiis": "Celtiis", "orange": "Orange Money", "wave": "Wave", "airtel": "Airtel", "mpesa": "M-Pesa", "telecel": "Telecel", "amana": "Amana"}
FCFA_COUNTRIES = {'SN', 'CM', 'TG', 'NE', 'BF', 'CG', 'CI', 'GA', 'BJ', 'TD', 'ML'}
MANUAL_NETWORKS = ("mobile", "paypal")
