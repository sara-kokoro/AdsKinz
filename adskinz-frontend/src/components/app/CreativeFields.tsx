import { useEffect, useRef, useState } from "react";
import { Bold, EyeOff, ImagePlus, Italic, Quote, Underline, X } from "lucide-react";
import { toast } from "sonner";
import { inputCls } from "@/components/app/PageHeader";
import { api } from "@/lib/api/endpoints";
import { BUTTON_LABELS, LIMITS } from "@/lib/constants";
import { t, getLang } from "@/i18n";
import { sanitizeAdHtml } from "@/lib/sanitize";

export type Draft = { copy: string; buttonLabel: string; imageUrl: string | null };
export const emptyDraft = (): Draft => ({ copy: "", buttonLabel: BUTTON_LABELS[0].value, imageUrl: null });
const MAX = 900; // AD_TEXT_MAX_LENGTH côté backend

const TAGS: Record<string, string> = { B: "b", STRONG: "b", I: "i", EM: "i", U: "u", BLOCKQUOTE: "blockquote" };

/** Contenu visuel de l'éditeur → HTML accepté par Telegram. */
function toTelegram(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/\u00a0/g, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  if (!(node instanceof HTMLElement)) return "";
  if (node.tagName === "BR") return "\n";
  const inner = Array.from(node.childNodes).map(toTelegram).join("");
  if (node.tagName === "DIV" || node.tagName === "P") return `\n${inner === "\n" ? "" : inner}`;
  if (!inner) return "";
  if (node.classList.contains("tg-spoiler")) return `<span class="tg-spoiler">${inner}</span>`;
  const tag = TAGS[node.tagName];
  return tag ? `<${tag}>${inner}</${tag}>` : inner;
}
const serialize = (el: HTMLElement) => Array.from(el.childNodes).map(toTelegram).join("").replace(/^\n/, "");

export function CreativeFields({ value, onChange }: { value: Draft; onChange: (v: Draft) => void }) {
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const en = getLang() === "en";
  // L'envoi est asynchrone : on garde la dernière saisie pour ne pas l'écraser.
  const latest = useRef(value);
  latest.current = value;
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const imageUrl = await api.campaigns.uploadImage(file);
      onChange({ ...latest.current, imageUrl });
    } catch (e) {
      toast.error(`${en ? "Image upload failed" : "L’envoi de l’image a échoué"}${e instanceof Error ? ` : ${e.message}` : ""}`);
    } finally {
      setBusy(false);
    }
  };
  // Texte venu d'ailleurs (suggestion IA, remise à zéro) : on le réaffiche.
  useEffect(() => {
    const el = area.current;
    if (el && serialize(el) !== value.copy) el.innerHTML = sanitizeAdHtml(value.copy);
  }, [value.copy]);
  const sync = () => { if (area.current) onChange({ ...value, copy: serialize(area.current) }); };
  /** Citation et spoiler : entoure la sélection, ou retire la mise en forme si elle y est déjà. */
  const wrap = (selector: string, tag: string, className = "") => {
    const sel = window.getSelection();
    const root = area.current;
    if (!root || !sel?.rangeCount || !root.contains(sel.anchorNode)) return;
    const found = sel.anchorNode?.parentElement?.closest(selector);
    if (found && root.contains(found)) found.replaceWith(...Array.from(found.childNodes));
    else if (sel.isCollapsed) return void toast.info(en ? "Select a word or a sentence first." : "Sélectionnez d’abord un mot ou une phrase.");
    else {
      const range = sel.getRangeAt(0);
      const box = document.createElement(tag);
      box.className = className;
      box.appendChild(range.extractContents());
      range.insertNode(box);
    }
    sync();
  };
  const exec = (command: string) => { area.current?.focus(); document.execCommand(command); sync(); };
  const tools = [
    { label: en ? "Bold" : "Gras", Icon: Bold, run: () => exec("bold") },
    { label: en ? "Italic" : "Italique", Icon: Italic, run: () => exec("italic") },
    { label: en ? "Underline" : "Souligné", Icon: Underline, run: () => exec("underline") },
    { label: en ? "Quote" : "Citation", Icon: Quote, run: () => wrap("blockquote", "blockquote") },
    { label: "Spoiler", Icon: EyeOff, run: () => wrap(".tg-spoiler", "span", "tg-spoiler") },
  ];
  return (
    <div className="space-y-2">
      {value.imageUrl ? (
        <div className="relative">
          <img src={value.imageUrl} alt="" className="max-h-56 w-full rounded-2xl object-cover" />
          <button type="button" aria-label={t("common.delete")} className="absolute right-2 top-2 rounded-full bg-background p-2" onClick={() => onChange({ ...value, imageUrl: null })}><X className="h-4 w-4" /></button>
        </div>
      ) : (
        <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border text-[13px] text-subtle">
          <ImagePlus className="h-5 w-5" />{busy ? t("x.uploading") : t("x.addImage")}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        </label>
      )}
      <div className="relative">
        <div ref={area} role="textbox" aria-multiline="true" aria-label={t("camp.adText")} contentEditable suppressContentEditableWarning onInput={sync}
          onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }}
          className={`${inputCls} ad-html h-auto min-h-28 whitespace-pre-wrap break-words py-2`} />
        {!value.copy && <span className="pointer-events-none absolute left-3 top-2 text-[14px] text-subtle">{t("camp.adText")}</span>}
      </div>
      <div role="toolbar" aria-label={en ? "Text formatting" : "Mise en forme"} className="flex gap-1.5">
        {tools.map((x) => <button key={x.label} type="button" aria-label={x.label} title={x.label} onPointerDown={(e) => e.preventDefault()} onClick={x.run} className="pressable flex min-h-11 flex-1 items-center justify-center rounded-lg border border-border bg-surface"><x.Icon className="h-4 w-4" /></button>)}
      </div>
      <p className="num text-right text-[11px] text-subtle">{value.copy.length} / {MAX} (min. {LIMITS.minAdTextLength})</p>
      <select className={inputCls} value={value.buttonLabel} onChange={(e) => onChange({ ...value, buttonLabel: e.target.value })}>{BUTTON_LABELS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}</select>
    </div>
  );
}
