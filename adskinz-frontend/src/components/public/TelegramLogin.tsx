import { useEffect, useRef } from "react";
import { mountTelegramLogin, type TelegramUser } from "@/lib/telegram";

export function TelegramLogin({ onAuth }: { onAuth: (u: TelegramUser) => void; disabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) mountTelegramLogin(ref.current, onAuth);
  }, [onAuth]);
  return <div ref={ref} className="flex min-h-12 justify-center" />;
}
