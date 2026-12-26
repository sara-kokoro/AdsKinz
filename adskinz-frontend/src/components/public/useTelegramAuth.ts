import { useNavigate } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import type { Mode } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import type { TelegramUser } from "@/lib/telegram";

/** Signs in with Telegram; a new account without a role goes to /choose-role first. */
export function useTelegramAuth(role: Mode | undefined, redirect: string | undefined) {
  const { startSession, setPendingTelegram } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const onAuth = useCallback(
    async (u: TelegramUser) => {
      setBusy(true);
      try {
        const payload: Record<string, string | number> = { ...u };
        if (role) payload["role"] = role;
        const tokens = await api.auth.telegram(payload);
        await startSession(tokens);
        navigate({ to: (redirect ?? "/app") as string });
      } catch (e) {
        if (e instanceof ApiError && e.code === "role_required") {
          setPendingTelegram(u);
          navigate({ to: "/choose-role" });
        } else toast.error(errorMessage(e));
      } finally {
        setBusy(false);
      }
    },
    [role, redirect, startSession, setPendingTelegram, navigate],
  );
  return { onAuth, busy };
}
