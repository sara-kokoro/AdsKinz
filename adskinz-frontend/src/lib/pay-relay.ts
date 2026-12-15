// Relais de dépôts Mobile Money (pay.adskinz.me/pay/{token}).
// Le token est signé par JessiKaPay : le montant et les chemins de webhook
// viennent uniquement de lui, jamais de cette page.

const API_BASE = (
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined) || "https://api.adskinz.me"
).replace(/\/$/, "");

export const JKPAY_URL =
  (import.meta.env["VITE_JKPAY_URL"] as string | undefined) || "https://jkpay.vercel.app";

export type RelayStatus = "pending" | "success" | "failed";

export class RelayError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function relayFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    throw new RelayError("Connexion impossible. Vérifie ta connexion et réessaie.", 0);
  }
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const detail = body?.["detail"];
    const message =
      typeof detail === "string"
        ? detail
        : detail && typeof detail === "object" && typeof (detail as { message?: unknown }).message === "string"
          ? (detail as { message: string }).message
          : res.status === 400
            ? "Lien de dépôt invalide ou expiré."
            : "Une erreur est survenue. Réessaie dans un instant.";
    throw new RelayError(message, res.status);
  }
  return body as T;
}

export function initRelayPayment(token: string) {
  return relayFetch<{ status: string; payment_url?: string | null; already_initiated?: boolean }>(
    `/pay/${encodeURIComponent(token)}/init`,
    { method: "POST", body: "{}" },
  );
}

export function getRelayStatus(token: string) {
  return relayFetch<{ status: RelayStatus; amount?: number | null }>(
    `/pay/${encodeURIComponent(token)}/status`,
  );
}
