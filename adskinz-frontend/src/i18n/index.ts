import { useSyncExternalStore } from "react";
import fr from "./fr.json";
import en from "./en.json";

export type Lang = "fr" | "en";
const dicts: Record<Lang, Record<string, unknown>> = { fr, en };
const KEY = "adskinz.lang";
let lang: Lang = "fr";
const listeners = new Set<() => void>();

export function initLang() {
  if (typeof window === "undefined") return;
  const saved = window.localStorage.getItem(KEY);
  // Keep the SSR French snapshot stable during hydration. A saved explicit choice
  // still wins; browser-language auto-detection would change text before hydration.
  const next: Lang = saved === "en" || saved === "fr" ? saved : "fr";
  if (next !== lang) setLang(next, false);
}
export function getLang(): Lang {
  return lang;
}
export function setLang(l: Lang, persist = true) {
  lang = l;
  if (persist && typeof window !== "undefined") window.localStorage.setItem(KEY, l);
  if (typeof document !== "undefined") document.documentElement.lang = l;
  listeners.forEach((fn) => fn());
}

function lookup(d: Record<string, unknown>, key: string): string | undefined {
  let cur: unknown = d;
  for (const part of key.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof cur === "string" ? cur : undefined;
}

export function t(key: string, vars?: Record<string, string | number>): string {
  let s = lookup(dicts[lang], key) ?? lookup(dicts.fr, key) ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{{${k}}}`, String(v));
  return s;
}

export function useT() {
  const current = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => lang,
    () => "fr" as Lang,
  );
  return { t, lang: current, setLang };
}
