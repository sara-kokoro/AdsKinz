import { LOGIN_BOT } from "./constants";

export type TelegramUser = {
  id: number; first_name: string; last_name?: string; username?: string;
  photo_url?: string; auth_date: number; hash: string;
};

/** Mounts the official Login Widget. Browser only: call from useEffect. */
export function mountTelegramLogin(container: HTMLElement, onAuth: (u: TelegramUser) => void) {
  (window as unknown as Record<string, unknown>)["onTelegramAuth"] = onAuth;
  container.innerHTML = "";
  const s = document.createElement("script");
  s.src = "https://telegram.org/js/telegram-widget.js?22";
  s.async = true;
  s.setAttribute("data-telegram-login", LOGIN_BOT);
  s.setAttribute("data-size", "large");
  s.setAttribute("data-radius", "14");
  s.setAttribute("data-request-access", "write");
  s.setAttribute("data-onauth", "onTelegramAuth(user)");
  container.appendChild(s);
}
