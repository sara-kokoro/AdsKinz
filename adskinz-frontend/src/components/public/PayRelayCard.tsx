import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { getRelayStatus, RelayError, type RelayStatus } from "@/lib/pay-relay";

const POLL_MS = 3000;
const MAX_POLL_MS = 10 * 60 * 1000;

export type RelayPhase = "loading" | "pending" | "success" | "failed" | "error";

/** Interroge le statut du paiement toutes les 3 s jusqu'à son issue. */
export function useRelayPolling(token: string, enabled: boolean) {
  const [state, setState] = useState<{ phase: RelayStatus | "error"; message: string }>({
    phase: "pending",
    message: "",
  });

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      try {
        const r = await getRelayStatus(token);
        if (stopped) return;
        if (r.status === "success" || r.status === "failed") {
          setState({ phase: r.status, message: "" });
          return;
        }
      } catch (e) {
        if (stopped) return;
        // Lien invalide / dépôt introuvable : inutile de continuer.
        if (e instanceof RelayError && (e.status === 400 || e.status === 404)) {
          setState({ phase: "error", message: e.message });
          return;
        }
        // Erreur réseau ou 5xx : on réessaie au prochain tour.
      }
      if (Date.now() - startedAt < MAX_POLL_MS) timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [token, enabled]);

  return state;
}

const ICONS: Record<RelayPhase, ReactNode> = {
  loading: <Loader2 className="h-8 w-8 animate-spin text-primary" />,
  pending: <Loader2 className="h-8 w-8 animate-spin text-primary" />,
  success: <CheckCircle2 className="h-8 w-8 text-primary" />,
  failed: <XCircle className="h-8 w-8 text-destructive" />,
  error: <XCircle className="h-8 w-8 text-destructive" />,
};

export function PayRelayCard({
  phase,
  title,
  description,
  children,
}: {
  phase: RelayPhase;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-5 text-foreground">
      <a href="https://adskinz.me" aria-label="AdsKinz" className="pressable mb-8">
        <Logo size={34} />
      </a>
      <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-8 text-center shadow-xl shadow-background/30">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-background/60">
          {ICONS[phase]}
        </div>
        <h1 className="mt-5 font-display text-[24px] font-bold">{title}</h1>
        <p className="mt-2 text-[14px] text-muted-foreground">{description}</p>
        {children && <div className="mt-6 flex flex-col gap-2">{children}</div>}
      </div>
    </div>
  );
}
