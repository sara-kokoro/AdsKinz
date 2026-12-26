import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/errors";
import type { Mode } from "@/lib/api/types";

export const q = {
  wallet: queryOptions({ queryKey: ["wallet"], queryFn: api.wallet.get, staleTime: 10_000 }),
  ledger: queryOptions({ queryKey: ["wallet", "ledger"], queryFn: api.wallet.ledger }),
  deposits: queryOptions({ queryKey: ["deposits"], queryFn: api.wallet.deposits }),
  withdrawals: queryOptions({ queryKey: ["withdrawals"], queryFn: api.wallet.withdrawals }),
  // select déballe {items,total} en simple tableau : tous les écrans qui consomment
  // ces listes continuent de recevoir un tableau, comme avant, sans rien changer
  // chez eux ; le total reste disponible via queryClient si jamais on en a besoin.
  campaigns: queryOptions({ queryKey: ["campaigns"], queryFn: api.campaigns.list, select: (r) => r.items }),
  campaign: (id: string) => queryOptions({ queryKey: ["campaign", id], queryFn: () => api.campaigns.get(id) }),
  advStats: queryOptions({ queryKey: ["advertiser", "stats"], queryFn: api.campaigns.stats }),
  pubStats: queryOptions({ queryKey: ["publisher", "stats"], queryFn: api.channels.publisherStats }),
  // Les chaînes supprimées (archivées) quittent la liste et vivent dans Profil → Archives.
  channels: queryOptions({ queryKey: ["channels"], queryFn: api.channels.list, select: (r) => r.items.filter((c) => c.status !== "archived") }),
  archivedChannels: queryOptions({ queryKey: ["channels"], queryFn: api.channels.list, select: (r) => r.items.filter((c) => c.status === "archived") }),
  channel: (id: string) => queryOptions({ queryKey: ["channel", id], queryFn: () => api.channels.get(id) }),
  channelStats: (id: string) => queryOptions({ queryKey: ["channel", id, "stats"], queryFn: () => api.channels.stats(id) }),
  miniapps: queryOptions({ queryKey: ["miniapps"], queryFn: api.miniapps.list, select: (r) => r.items }),
  miniapp: (id: string) => queryOptions({ queryKey: ["miniapp", id], queryFn: () => api.miniapps.get(id) }),
  notifications: queryOptions({ queryKey: ["notifications"], queryFn: api.account.notifications }),
  referrals: (mode: Mode) => queryOptions({ queryKey: ["referrals", mode], queryFn: () => api.account.referrals(mode) }),
  depositNetworks: queryOptions({ queryKey: ["deposit-networks"], queryFn: api.wallet.depositNetworks, staleTime: 60_000 }),
  depositAddress: (n: string) => queryOptions({ queryKey: ["deposit-address", n], queryFn: () => api.wallet.depositAddress(n), staleTime: 0 }),
};

/** Mutation that shows the translated error toast and invalidates the given keys on success. */
export function useApiMutation<TVars, TData>(
  fn: (v: TVars) => Promise<TData>,
  opts: { invalidate?: unknown[][]; success?: string; onSuccess?: (d: TData) => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (d) => {
      opts.invalidate?.forEach((k) => qc.invalidateQueries({ queryKey: k }));
      if (opts.success) toast.success(opts.success, { duration: 3000 });
      opts.onSuccess?.(d);
    },
    onError: (e) => {
      toast.error(errorMessage(e), { duration: 6000 });
    },
  });
}
