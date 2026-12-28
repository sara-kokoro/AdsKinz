import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Image, LayoutTemplate, List, Bold, Check, Code2, EyeOff, Highlighter, Italic, Link2, Strikethrough, Subscript, Superscript, Underline, Plus, Redo2, Send, Square, Table, Trash2, Type, Undo2, X } from "lucide-react";
import { btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { apiFetch } from "@/lib/api/client";
import { api } from "@/lib/api/endpoints";
import { getLang } from "@/i18n";
import { sanitizeAdHtml } from "@/lib/sanitize";

type Block = Record<string, any>;
const EN: Record<string, string> = {"Valider": "Done", "Écris au moins 10 caractères.": "Write at least 10 characters.", "Titre": "Title", "Paragraphe": "Text", "Texte": "Text", "Citation": "Quote", "Citation centrée": "Pull quote", "Citation en exergue": "Pull quote", "Liste": "List", "Listes": "Lists", "Tableau": "Table", "Bloc repliable": "Collapsible", "Séparateur": "Divider", "Pied": "Footer", "Pied de page": "Footer", "Code": "Code", "Formule": "Formula", "Ancre": "Anchor", "Image": "Photo", "Vidéo ou GIF": "Video or GIF", "Collage": "Collage", "Diaporama": "Slideshow", "Boutons": "Buttons", "Bouton": "Button", "Médias": "Media", "Modèles": "Templates", "Carte": "Card", "Page vide": "Blank", "Liste à puces": "Bulleted list", "Liste numérotée": "Numbered list", "Liste cochée": "Checklist", "Écris quelque chose...": "Write something...", "Nom de l'ancre": "Anchor name", "Élément": "Item", "Case": "Cell", "Ligne en plus": "Add row", "Colonne en plus": "Add column", "Titre du bloc repliable": "Collapsible title", "Contenu caché": "Hidden content", "Ajouter une légende": "Add a caption", "Choisir une photo": "Choose a photo", "Choisir une vidéo ou un GIF (7 Mo max)": "Choose a video or GIF (7 MB max)", "Choisir des médias": "Choose media", "Nom du bouton": "Button name", "Texte à copier": "Text to copy", "Lien https://": "https:// link", "Ouvrir un lien": "Open a link", "Copier un texte": "Copy a text", "Enregistrer": "Save", "Fermer": "Close", "Annuler": "Undo", "Rétablir": "Redo", "Recevoir sur Telegram": "Send to my Telegram", "Monter": "Move up", "Descendre": "Move down", "Supprimer": "Delete", "Vérification auprès de Telegram...": "Checking with Telegram...", "Publication enregistrée.": "Post saved.", "Envoyée sur ton Telegram.": "Sent to your Telegram.", "Envoi en cours...": "Uploading...", "Le fichier doit faire moins de 7 Mo.": "The file must be under 7 MB.", "Format accepté : photo, GIF ou vidéo MP4.": "Accepted: photo, GIF or MP4 video.", "Sélectionne d'abord du texte.": "Select some text first.", "Adresse du lien": "Link address", "Quitter sans enregistrer ?": "Leave without saving?", "Remplacer le contenu actuel ?": "Replace current content?", "Échec": "Failed", "Sponsorisé via AdsKinz": "Sponsored via AdsKinz", "Premier avantage": "First benefit", "Nom de ta marque": "Your brand name", "Ta description": "Your description", "Ton titre": "Your title", "Ton argument fort": "Your key argument", "Les détails": "The details", "Découvrir": "Discover", "En savoir plus": "Learn more", "Avantage 1": "Benefit 1", "Avantage 2": "Benefit 2", "<b>Publicité</b>": "<b>Ad</b>"};
const tr = (s: string) => (getLang() === "en" ? (EN[s] ?? s) : s);
const NAMES: Record<string, string> = {
  heading: "Titre", paragraph: "Paragraphe", quote: "Citation", pullquote: "Citation centrée",
  list: "Liste", table: "Tableau", details: "Bloc repliable", divider: "Séparateur", footer: "Pied",
  code: "Code", math: "Formule", anchor: "Ancre", image: "Image", video: "Vidéo ou GIF",
  audio: "Audio ou vocal", document: "Document", map: "Carte", collage: "Collage",
  slideshow: "Diaporama", buttons: "Boutons",
};

const make = (type: string): Block => ({
  type,
  ...(type === "list" ? { style: "bullet", items: [] } : {}),
  ...(type === "table" ? { rows: [] } : {}),
  ...(type === "details" ? { title: tr("En savoir plus"), blocks: [] } : {}),
  ...(type === "collage" || type === "slideshow" ? { media: [] } : {}),
  ...(type === "buttons" ? { align: "", buttons: [{ label: tr("Découvrir"), color: "blue", kind: "url", url: "" }] } : {}),
});
const b = (type: string, extra: Block = {}): Block => ({ ...make(type), ...extra });
const items = (style: string) => b("list", { style, items: [{ text: tr("Premier avantage"), checked: true }] });
const TEMPLATES: Record<string, () => Block[]> = {
  Carte: () => [b("image"), b("paragraph", { text: tr("<b>Publicité</b>") }), b("heading", { text: tr("Nom de ta marque") }), b("paragraph", { text: tr("Ta description") }), b("divider"), b("buttons")],
  Titre: () => [b("heading", { level: 2, text: tr("Ton titre") }), b("image"), items("bullet"), b("buttons")],
  Tableau: () => [b("image"), b("heading", { text: tr("Ton titre") }), b("table", { rows: [[tr("Avantage 1")], [tr("Avantage 2")]] }), b("details", { blocks: [b("paragraph", { text: tr("Les détails") })] }), b("buttons")],
  Liste: () => [b("heading", { text: tr("Nom de ta marque") }), b("image"), b("paragraph", { text: tr("Ta description") }), items("check"), b("buttons")],
  Citation: () => [b("image"), b("heading", { text: tr("Ton titre") }), b("quote", { text: tr("Ton argument fort") }), b("buttons")],
  "Page vide": () => [],
};

const plain = (s: unknown) => new DOMParser().parseFromString(String(s ?? "").replace(/<\/(p|div)>|<br>/g, " "), "text/html").body.textContent ?? "";
const lines = (v: string) => v.split("\n");
let seq = 0;
const tag = (blocks: Block[]) => blocks.map((x) => ({ ...x, _k: x._k ?? `${Date.now()}-${seq++}` }));
const MENUS: Record<string, { label: string; icon: typeof Type; types: string[] }> = {
  text: { label: "Texte", icon: Type, types: ["heading", "paragraph", "quote", "pullquote", "code", "footer"] },
  list: { label: "Listes", icon: List, types: ["list:bullet", "list:number", "list:check"] },
  table: { label: "Tableau", icon: Table, types: ["table", "details", "divider", "math", "anchor"] },
  media: { label: "Médias", icon: Image, types: ["image", "video", "collage", "slideshow"] },
  button: { label: "Bouton", icon: Square, types: ["buttons"] },
};
const label = (t: string) => tr(({ "list:bullet": "Liste à puces", "list:number": "Liste numérotée", "list:check": "Liste cochée" })[t] ?? NAMES[t]);
const TEXT = ["heading", "paragraph", "quote", "pullquote", "code", "footer"];
const bare = "w-full bg-transparent outline-hidden placeholder:text-subtle";
const COLORS: Record<string, string> = { blue: "bg-sky-500", green: "bg-emerald-500", red: "bg-red-500" };

/** Texte modifiable directement, avec sa mise en forme visible. */
function Rich({ html, hint, className, onChange, onEnter }: { html: string; hint: string; className?: string; onChange: (v: string) => void; onEnter?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) ref.current.innerHTML = sanitizeAdHtml(html); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-label={tr(hint)} data-hint={tr(hint)}
      className={`min-h-7 break-words outline-hidden empty:before:text-subtle empty:before:content-[attr(data-hint)] ${className ?? ""}`}
      onInput={(e) => onChange(e.currentTarget.textContent ? e.currentTarget.innerHTML.replace(/<(\/?)strong>/g, "<$1b>").replace(/<(\/?)em>/g, "<$1i>").replace(/<(\/?)strike>/g, "<$1s>") : "")}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onEnter?.(); } }}
      onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }} />
  );
}

type Legacy = { copy: string; buttonLabel: string; destinationUrl?: string; imageUrl: string | null };

export type RichDraft = { blocks: Block[]; copy: string; imageUrl: string | null; url: string };
/** Publication composée avant que la campagne existe : rien n'est envoyé au serveur. */
type DraftMode = { blocks: Block[] | null; onDone: (d: RichDraft) => void };

/** Les boutons laissés sans lien mènent vers la destination de la campagne. */
export const fillLinks = (blocks: Block[], link: string): Block[] => blocks.map((k) =>
  k.type === "buttons" ? { ...k, buttons: k.buttons.map((x: Block) => (x.kind === "url" && !x.url ? { ...x, url: link } : x)) }
    : k.blocks ? { ...k, blocks: fillLinks(k.blocks, link) } : k);

export function RichEditor({ campaignId, creativeId, legacy, fallbackUrl, draft, onClose }: { campaignId?: string; creativeId: string | null; legacy?: Legacy; fallbackUrl: string; draft?: DraftMode; onClose: () => void }) {
  const client = useQueryClient();
  const [id, setId] = useState(creativeId);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [card, setCard] = useState(false);
  const [menu, setMenu] = useState("");
  const [active, setActive] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const past = useRef<Block[][]>([]);
  const future = useRef<Block[][]>([]);
  const last = useRef(0);

  const starter = (): Block[] => legacy
    ? [...(legacy.imageUrl ? [b("image", { url: legacy.imageUrl })] : []),
       ...lines(legacy.copy.replace(/&amp;(amp;)+/g, "&amp;")).filter((l) => l.trim()).map((text) => b("paragraph", { text })),
       b("buttons", { buttons: [{ label: legacy.buttonLabel, color: "blue", kind: "url", url: legacy.destinationUrl ?? fallbackUrl }] })]
    : [b("heading"), b("paragraph"), ...(draft ? [b("buttons")] : [])];

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const load = creativeId
      ? apiFetch<{ blocks: Block[] | null }>(`/advertiser/campaigns/${campaignId}/creatives/${creativeId}/blocks`)
      : Promise.resolve({ blocks: draft?.blocks ?? null });
    load.then((r) => {
      const inner = r.blocks?.[0]?.type === "quote" ? r.blocks[0].blocks : null;
      setCard(Boolean(inner));
      setBlocks(tag(inner ?? r.blocks ?? starter()));
      setVersion((v) => v + 1);
    }).catch((e) => setMsg(e.message));
    return () => { document.body.style.overflow = ""; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const view = window.visualViewport;
    const fit = () => setHeight(view?.height);
    fit();
    view?.addEventListener("resize", fit);
    return () => view?.removeEventListener("resize", fit);
  }, []);

  const change = (next: Block[]) => {
    if (Date.now() - last.current > 800) past.current.push(blocks);
    last.current = Date.now();
    future.current = [];
    setBlocks(next);
  };
  const travel = (from: typeof past, to: typeof past) => {
    const state = from.current.pop();
    if (!state) return;
    to.current.push(blocks);
    setBlocks(state);
    setVersion((v) => v + 1);
  };
  const patch = (i: number, p: Block) => change(blocks.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const create = (kind: string) => {
    const [type, style] = kind.split(":");
    return tag([style ? b("list", { style, items: [{ text: "", checked: true }] }) : type === "table" ? b("table", { rows: [["", ""], ["", ""]] }) : b(type)])[0];
  };
  const place = (next: Block[], id: string) => {
    change(next);
    setActive(id);
    setVersion((v) => v + 1);
    setMenu("");
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-block="${id}"]`);
      el?.querySelector<HTMLElement>("[contenteditable], input, textarea")?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 30);
  };
  const insertAfter = (i: number, kind: string) => {
    const block = create(kind);
    place([...blocks.slice(0, i + 1), block, ...blocks.slice(i + 1)], block._k);
  };
  /** L'élément arrive là où se trouve le curseur, jamais en bas de page. */
  const add = (kind: string) => {
    const i = blocks.findIndex((x) => x._k === active);
    const now = blocks[i];
    if (!now) return insertAfter(blocks.length - 1, kind);
    const isText = TEXT.includes(now.type);
    if (isText && TEXT.includes(kind)) return place(blocks.map((x, n) => (n === i ? { ...x, type: kind } : x)), now._k);
    const block = create(kind);
    if (isText && !plain(now.text).trim()) return place(blocks.map((x, n) => (n === i ? block : x)), block._k);
    const parts: Block[] = [now, block];
    const editor = document.querySelector(`[data-block="${now._k}"] [contenteditable]`);
    const selection = window.getSelection();
    if (isText && editor && selection?.rangeCount && editor.contains(selection.anchorNode)) {
      const html = (toStart: boolean) => {
        const range = selection.getRangeAt(0).cloneRange();
        if (toStart) range.setStart(editor, 0);
        else range.setEnd(editor, editor.childNodes.length);
        const box = document.createElement("div");
        box.append(range.cloneContents());
        return box.innerHTML;
      };
      const before = html(true);
      const after = html(false);
      if (plain(before).trim() && plain(after).trim()) parts.splice(0, 2, { ...now, text: before }, block, { ...now, _k: `${now._k}-b`, text: after });
      else if (!plain(before).trim()) parts.reverse();
    }
    place([...blocks.slice(0, i), ...parts, ...blocks.slice(i + 1)], block._k);
  };
  const move = (i: number, d: number) => {
    const next = [...blocks];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x);
    change(next);
  };
  const format = (name: string) => {
    const picked = window.getSelection()?.toString() ?? "";
    if (["bold", "italic", "underline", "strikeThrough"].includes(name)) return document.execCommand(name);
    if (!picked) return setMsg(tr("Sélectionne d'abord du texte."));
    const url = name === "a" ? window.prompt(tr("Adresse du lien"), "https://") : "";
    if (url === null) return;
    const safe = picked.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    document.execCommand("insertHTML", false, name === "a" ? `<a href="${url.replace(/"/g, "")}">${safe}</a>` : `<${name}>${safe}</${name}>`);
  };

  const body = () => blocks.filter((k) => !(["heading", "paragraph"].includes(k.type) && !plain(k.text).trim())).map(({ _k, ...k }) => k);
  const run = async (kind: "save" | "preview") => {
    const content = body();
    const json = { blocks: card ? [{ type: "quote", blocks: content }] : content };
    const buttons = content.find((k) => k.type === "buttons")?.buttons ?? [];
    const url = buttons.find((x: Block) => x.kind === "url")?.url || legacy?.destinationUrl || fallbackUrl;
    if (draft) {
      const kept = content.filter((k) => !(["image", "video"].includes(k.type) && !k.url));
      const inner = card ? [{ type: "quote", blocks: kept }] : kept;
      const copy = [...kept.map((k) => plain(k.text ?? k.title)), ...kept.flatMap((k) => k.items?.map((x: Block) => x.text) ?? [])].filter(Boolean).join("\n").trim();
      if (copy.length < 10) return setMsg(tr("Écris au moins 10 caractères."));
      draft.onDone({
        blocks: inner,
        copy: copy.slice(0, 800).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").slice(0, 900),
        imageUrl: kept.find((k) => k.type === "image")?.url ?? null,
        url: buttons.find((x: Block) => x.kind === "url")?.url ?? "",
      });
      return onClose();
    }
    setBusy(true);
    setMsg(tr("Vérification auprès de Telegram..."));
    try {
      let current = id;
      if (!current) {
        const copy = content.map((k) => plain(k.text)).join("\n").trim();
        const r: any = await api.campaigns.addCreative(campaignId, { copy: copy.slice(0, 900), buttonLabel: "Open", destinationUrl: url, imageUrl: content.find((k) => k.type === "image")?.url ?? null });
        current = r.creatives.at(-1).id as string;
        setId(current);
      }
      await apiFetch(`/advertiser/campaigns/${campaignId}/creatives/${current}/${kind === "save" ? "blocks" : "preview"}`, { method: kind === "save" ? "PUT" : "POST", json, timeoutMs: 60000 });
      setMsg(tr(kind === "save" ? "Publication enregistrée." : "Envoyée sur ton Telegram."));
      await client.invalidateQueries({ queryKey: ["campaign", campaignId] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Échec");
    } finally {
      setBusy(false);
    }
  };
  const send = async (file: File) => {
    const ok = ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4"].includes(file.type);
    if (!ok) throw new Error(tr("Format accepté : photo, GIF ou vidéo MP4."));
    if (file.size > 7 * 1024 * 1024) throw new Error(tr("Le fichier doit faire moins de 7 Mo."));
    const r = await apiFetch<{ upload_url: string; public_url: string; content_type: string }>("/advertiser/campaigns/media-url", { method: "POST", json: { contentType: file.type, size: file.size } });
    const put = await fetch(r.upload_url, { method: "PUT", headers: { "Content-Type": r.content_type }, body: file });
    if (!put.ok) throw new Error(tr("Échec"));
    return { url: r.public_url, type: file.type.startsWith("video") || file.type === "image/gif" ? "video" : "image" };
  };
  const upload = async (i: number, files: FileList | null, many = false) => {
    if (!files?.length) return;
    setMsg(tr("Envoi en cours..."));
    try {
      const sent = await Promise.all(Array.from(files).slice(0, 10).map(send));
      patch(i, many ? { media: [...blocks[i].media, ...sent] } : { url: sent[0].url });
      setMsg("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : tr("Échec"));
    }
  };
  const picker = (i: number, hint: string, accept: string, many = false) => (
    <label className="flex h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-[13px] text-subtle">
      <Image className="h-6 w-6" />{tr(hint)}
      <input type="file" accept={accept} multiple={many} className="sr-only" onChange={(e) => upload(i, e.target.files, many)} />
    </label>
  );

  const field = (value: unknown, set: (v: string) => void, hint: string) => (
    <input className={inputCls} value={String(value ?? "")} placeholder={tr(hint)} aria-label={tr(hint)} onChange={(e) => set(e.target.value)} />
  );

  const render = (k: Block, i: number) => {
    const on = active === k._k;
    const key = `${version}-${k._k}`;
    const rich = (value: string, set: (v: string) => void, hint: string, cls = "", enter?: () => void) => (
      <Rich key={key} html={value} hint={hint} className={cls} onChange={set} onEnter={enter} />
    );
    const text = (hint: string, cls = "") => rich(k.text ?? "", (v) => patch(i, { text: v }), hint, cls, () => insertAfter(i, "paragraph"));
    switch (k.type) {
      case "heading": return text("Titre", "font-serif text-[24px] font-bold");
      case "paragraph": return text("Écris quelque chose...");
      case "quote": return text("Citation", "border-l-4 border-primary pl-3");
      case "pullquote": return text("Citation en exergue", "text-center text-[18px] italic");
      case "footer": return text("Pied de page", "text-[12px] text-subtle");
      case "code": case "math": return text(NAMES[k.type], "rounded-lg bg-background p-3 font-mono text-[13px]");
      case "divider": return <hr className="border-border" />;
      case "anchor": return field(k.name, (name) => patch(i, { name }), "Nom de l'ancre");
      case "list": return (
        <div>
          {k.items.map((x: Block, n: number) => (
            <div key={`${key}-${n}`} className="flex items-center gap-2">
              <span className="text-subtle">{k.style === "number" ? `${n + 1}.` : k.style === "check" ? <input type="checkbox" checked={x.checked} onChange={(e) => patch(i, { items: k.items.map((y: Block, m: number) => (m === n ? { ...y, checked: e.target.checked } : y)) })} /> : "•"}</span>
              <input className={`${bare} min-h-9`} autoFocus={on && !x.text} value={x.text} placeholder={tr("Élément")}
                onChange={(e) => patch(i, { items: k.items.map((y: Block, m: number) => (m === n ? { ...y, text: e.target.value } : y)) })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") patch(i, { items: [...k.items.slice(0, n + 1), { text: "", checked: true }, ...k.items.slice(n + 1)] });
                  if (e.key === "Backspace" && !x.text && k.items.length > 1) { e.preventDefault(); patch(i, { items: k.items.filter((_: Block, m: number) => m !== n) }); }
                }} />
            </div>
          ))}
        </div>
      );
      case "table": return (
        <div className="space-y-2">
          <table className="w-full table-fixed"><tbody>{k.rows.map((row: string[], r: number) => (
            <tr key={r}>{row.map((cell, c) => (
              <td key={c} className="border border-border p-1"><input className={`${bare} min-h-8`} value={cell} placeholder={tr("Case")}
                onChange={(e) => patch(i, { rows: k.rows.map((y: string[], a: number) => (a === r ? y.map((z, d) => (d === c ? e.target.value : z)) : y)) })} /></td>
            ))}</tr>
          ))}</tbody></table>
          {on && <div className="flex gap-2">
            <button type="button" className={btnGhost} onClick={() => patch(i, { rows: [...k.rows, k.rows[0].map(() => "")] })}>{tr("Ligne en plus")}</button>
            <button type="button" className={btnGhost} onClick={() => patch(i, { rows: k.rows.map((y: string[]) => [...y, ""]) })}>{tr("Colonne en plus")}</button>
          </div>}
        </div>
      );
      case "details": return (
        <div className="rounded-lg border border-border p-3">
          <input className={`${bare} font-semibold`} value={k.title} placeholder={tr("Titre du bloc repliable")} onChange={(e) => patch(i, { title: e.target.value })} />
          {rich(k.blocks[0]?.text ?? "", (v) => patch(i, { blocks: [{ type: "paragraph", text: v }] }), "Contenu caché")}
        </div>
      );
      case "image": return (
        <div className="space-y-2">
          {k.url ? <img src={k.url} alt="" className="w-full rounded-lg" /> : picker(i, "Choisir une photo", "image/jpeg,image/png,image/webp")}
          <input className={`${bare} text-[13px] italic text-subtle`} value={k.caption ?? ""} placeholder="Ajouter une légende" onChange={(e) => patch(i, { caption: e.target.value })} />
        </div>
      );
      case "video": return (
        <div className="space-y-2">
          {!k.url ? picker(i, "Choisir une vidéo ou un GIF (7 Mo max)", "video/mp4,image/gif") : /\.gif$/i.test(k.url) ? <img src={k.url} alt="" className="w-full rounded-lg" /> : <video src={k.url} controls className="w-full rounded-lg" />}
          <input className={`${bare} text-[13px] italic text-subtle`} value={k.caption ?? ""} placeholder={tr("Ajouter une légende")} onChange={(e) => patch(i, { caption: e.target.value })} />
        </div>
      );
      case "collage": case "slideshow": return (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">{k.media.map((m: Block) => /\.mp4$/i.test(m.url) ? <video key={m.url} src={m.url} className="rounded-lg" /> : <img key={m.url} src={m.url} alt="" className="rounded-lg" />)}</div>
          {picker(i, "Choisir des médias", "image/jpeg,image/png,image/webp,image/gif,video/mp4", true)}
        </div>
      );
      default: {
        const set = (n: number, p: Block) => patch(i, { buttons: k.buttons.map((x: Block, m: number) => (m === n ? { ...x, ...p } : x)) });
        return (
          <div className="space-y-3">
            <div className="flex gap-2">{k.buttons.map((x: Block, n: number) => (
              <span key={n} className={`min-h-10 flex-1 rounded-xl px-2 py-2 text-center font-semibold text-white ${COLORS[x.color]}`}>{x.label || tr("Bouton")}</span>
            ))}</div>
            {on && k.buttons.map((x: Block, n: number) => (
              <div key={n} className="space-y-2 rounded-xl bg-background p-3">
                {field(x.label, (v) => set(n, { label: v }), "Nom du bouton")}
                {x.kind === "copy" ? field(x.text, (text) => set(n, { text }), "Texte à copier") : field(x.url, (url) => set(n, { url }), "Lien https://")}
                <div className="flex items-center gap-3">
                  {Object.keys(COLORS).map((c) => <button key={c} type="button" aria-label={c} onClick={() => set(n, { color: c })} className={`h-9 w-9 rounded-full ${COLORS[c]} ${x.color === c ? "ring-2 ring-foreground" : ""}`} />)}
                  <button type="button" className="ml-auto text-[13px] text-primary" onClick={() => set(n, { kind: x.kind === "copy" ? "url" : "copy" })}>{tr(x.kind === "copy" ? "Ouvrir un lien" : "Copier un texte")}</button>
                </div>
              </div>
            ))}
          </div>
        );
      }
    }
  };

  const tool = "flex h-11 min-w-11 shrink-0 items-center justify-center rounded-xl px-2 text-[14px] font-semibold disabled:opacity-40";
  const pop = "flex min-h-11 w-full items-center px-4 text-left text-[15px]";
  return createPortal(
    <div style={{ height }} className="fixed inset-x-0 top-0 z-[200] flex h-dvh flex-col bg-background text-foreground" role="dialog" aria-modal="true" aria-label="Éditeur de publication">
      <header className="flex items-center gap-1 border-b border-border px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button type="button" className={tool} aria-label={tr("Fermer")} onClick={() => { if (!past.current.length || msg === tr("Publication enregistrée.") || window.confirm(tr("Quitter sans enregistrer ?"))) onClose(); }}><X className="h-5 w-5" /></button>
        <button type="button" className={tool} aria-label={tr("Annuler")} disabled={!past.current.length} onClick={() => travel(past, future)}><Undo2 className="h-5 w-5" /></button>
        <button type="button" className={`${tool} mr-auto`} aria-label={tr("Rétablir")} disabled={!future.current.length} onClick={() => travel(future, past)}><Redo2 className="h-5 w-5" /></button>
        {!draft && <button type="button" className={tool} aria-label={tr("Recevoir sur Telegram")} disabled={busy || !blocks.length} onClick={() => run("preview")}><Send className="h-5 w-5" /></button>}
        <button type="button" className={btnPrimary} disabled={busy || !blocks.length} onClick={() => run("save")}>{tr(draft ? "Valider" : "Enregistrer")}</button>
      </header>
      {msg && <p role="status" className="border-b border-border px-4 py-2 text-[13px]">{msg}</p>}
      <main className="flex-1 overflow-y-auto px-4 py-4">
        <div className={`mx-auto max-w-xl space-y-3 ${card ? "border-l-4 border-primary pl-3" : ""}`}>
          {blocks.map((k, i) => (
            <div key={k._k} data-block={k._k} onFocus={() => setActive(k._k)} onClick={() => { setActive(k._k); setMenu(""); }}>
              {render(k, i)}
              {active === k._k && (
                <div className="mt-1 flex items-center justify-end gap-1 text-subtle">
                  <span className="mr-auto text-[11px]">{tr(NAMES[k.type])}</span>
                  <button type="button" className={tool} aria-label={tr("Monter")} disabled={!i} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" className={tool} aria-label={tr("Descendre")} disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" className={`${tool} text-danger`} aria-label={tr("Supprimer")} onClick={() => change(blocks.filter((x) => x._k !== k._k))}><Trash2 className="h-4 w-4" /></button>
                </div>
              )}
            </div>
          ))}
          <p className="text-[12px] text-primary">{tr("Sponsorisé via AdsKinz")}</p>
        </div>
      </main>
      <footer className="relative border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]" onMouseDown={(e) => e.preventDefault()}>
        {menu && (
          <div className="absolute bottom-full left-3 mb-2 max-h-[50vh] w-64 overflow-y-auto rounded-2xl border border-border bg-surface py-1 shadow-xl">
            {menu === "models"
              ? Object.entries(TEMPLATES).map(([name, build]) => <button key={name} type="button" className={pop} onClick={() => { if (window.confirm(tr("Remplacer le contenu actuel ?"))) { change(tag(build())); setCard(name === "Carte"); setVersion((v) => v + 1); } setMenu(""); }}>{tr(name)}</button>)
              : MENUS[menu].types.map((t) => <button key={t} type="button" className={pop} onClick={() => add(t)}><span className="mr-auto">{label(t)}</span>{blocks.find((x) => x._k === active)?.type === t && <Check className="h-4 w-4 text-primary" />}</button>)}
          </div>
        )}
        <div className="flex overflow-x-auto px-1">
          {([["bold", Bold], ["italic", Italic], ["underline", Underline], ["strikeThrough", Strikethrough], ["a", Link2], ["mark", Highlighter], ["tg-spoiler", EyeOff], ["code", Code2], ["sup", Superscript], ["sub", Subscript]] as const).map(([name, Icon]) => (
            <button key={name} type="button" className={tool} aria-label={name} onClick={() => format(name)}><Icon className="h-5 w-5" /></button>
          ))}
        </div>
        <div className="flex justify-around px-1 pb-1">
          {[...Object.entries(MENUS), ["models", { label: "Modèles", icon: LayoutTemplate }] as const].map(([name, m]) => (
            <button key={name} type="button" className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] ${menu === name ? "text-primary" : ""}`} onClick={() => setMenu(menu === name ? "" : name)}>
              <m.icon className="h-5 w-5" />{tr(m.label)}
            </button>
          ))}
        </div>
      </footer>
    </div>,
    document.body,
  );
}
