import { useEffect, useRef } from "react";
import { Send } from "lucide-react";
import { anyMocks } from "@/lib/api/endpoints";
import { mountTelegramLogin, type TelegramUser } from "@/lib/telegram";
import { useT } from "@/i18n";

export function TelegramLogin({ onAuth, disabled }: { onAuth: (u: TelegramUser) => void; disabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { t } = useT();
  const mock = anyMocks();
  useEffect(() => {
    if (!mock && ref.current) mountTelegramLogin(ref.current, onAuth);
  }, [mock, onAuth]);
  if (!mock) return <div ref={ref} className="flex min-h-12 justify-center" />;
  return (
    <button
      disabled={disabled}
      onClick={() => onAuth({ id: 1001, first_name: "Djame", username: "djame", auth_date: Math.floor(Date.now() / 1000), hash: "demo" })}
      className="pressable inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-info px-4 font-semibold text-primary-foreground disabled:opacity-50"
    >
      <Send className="h-4 w-4" /> {t("auth.telegram")}
    </button>
  );
}
