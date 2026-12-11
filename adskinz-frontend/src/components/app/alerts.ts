import { useQuery } from "@tanstack/react-query";
import { q } from "@/hooks/use-api";

/** Unread alerts shown on the bell. */
export function useAlerts() {
  const n = useQuery(q.notifications);
  return (n.data ?? []).filter((x) => !x.read);
}
