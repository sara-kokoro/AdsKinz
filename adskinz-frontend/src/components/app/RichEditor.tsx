import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Image, LayoutTemplate, List, Plus, Redo2, Send, Square, Table, Trash2, Type, Undo2, X } from "lucide-react";
import { btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { apiFetch } from "@/lib/api/client";
import { api } from "@/lib/api/endpoints";
import { sanitizeAdHtml } from "@/lib/sanitize";

type Block = Record<string, any>;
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
  ...(type === "details" ? { title: "En savoir plus", blocks: [] } : {}),
  ...(type === "collage" || type === "slideshow" ? { media: [] } : {}),
  ...(type === "buttons" ? { align: "", buttons: [{ label: "Découvrir", color: "blue", kind: "url", url: "" }] } : {}),
});
const b = (type: string, extra: Block = {}): Block => ({ ...make(type), ...extra });
const items = (style: string) => b("list", { style, items: [{ text: "Premier avantage", checked: true }] });
const TEMPLATES: Record<string, () => Block[]> = {
  Carte: () => [b("image"), b("paragraph", { text: "<b>Publicité</b>" }), b("heading", { text: "Nom de ta marque" }), b("paragraph", { text: "Ta description" }), b("divider"), b("buttons")],
  Titre: () => [b("heading", { level: 2, text: "Ton titre" }), b("image"), items("bullet"), b("buttons")],
  Tableau: () => [b("image"), b("heading", { text: "Ton titre" }), b("table", { rows: [["Avantage 1"], ["Avantage 2"]] }), b("details", { blocks: [b("paragraph", { text: "Les détails" })] }), b("buttons")],
  Liste: () => [b("heading", { text: "Nom de ta marque" }), b("image"), b("paragraph", { text: "Ta description" }), items("check"), b("buttons")],
  Citation: () => [b("image"), b("heading", { text: "Ton titre" }), b("quote", { text: "Ton argument fort" }), b("buttons")],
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
  media: { label: "Médias", icon: Image, types: ["image", "video", "audio", "document", "map", "collage", "slideshow"] },
  button: { label: "Bouton", icon: Square, types: ["buttons"] },
};
const label = (t: string) => ({ "list:bullet": "Liste à puces", "list:number": "Liste numérotée", "list:check": "Liste cochée" })[t] ?? NAMES[t];
const bare = "w-full bg-transparent outline-hidden placeholder:text-subtle";
const COLORS: Record<string, string> = { blue: "bg-sky-500", green: "bg-emerald-500", red: "bg-red-500" };

/** Texte modifiable directement, avec sa mise en forme visible. */
function Rich({ html, hint, className, onChange, onEnter }: { html: string; hint: string; className?: string; onChange: (v: string) => void; onEnter?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) ref.current.innerHTML = sanitizeAdHtml(html); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-label={hint} data-hint={hint}
      className={`min-h-7 break-words outline-hidden empty:before:text-subtle empty:before:content-[attr(data-hint)] ${className ?? ""}`}
      onInput={(e) => onChange(e.currentTarget.textContent ? e.currentTarget.innerHTML.replace(/<(\/?)strong>/g, "<$1b>").replace(/<(\/?)em>/g, "<$1i>").replace(/<(\/?)strike>/g, "<$1s>") : "")}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onEnter?.(); } }}
      onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }} />
  );
}

type Legacy = { copy: string; buttonLabel: string; destinationUrl?: string; imageUrl: string | null };

export function RichEditor({ campaignId, creativeId, legacy, fallbackUrl, onClose }: { campaignId: string; creativeId: string | null; legacy?: Legacy; fallbackUrl: string; onClose: () => void }) {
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
    : [b("heading"), b("paragraph")];

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const load = creativeId
      ? apiFetch<{ blocks: Block[] | null }>(`/advertiser/campaigns/${campaignId}/creatives/${creativeId}/blocks`)
      : Promise.resolve({ blocks: null });
    load.then((r) => {
      const inner = r.blocks?.[0]?.type === "quote" ? r.blocks[0].blocks : null;
      setCard(Boolean(inner));
      setBlocks(tag(inner ?? r.blocks ?? starter()));
      setVersion((v) => v + 1);
    }).catch((e) => setMsg(e.message));
    return () => { document.body.style.overflow = ""; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
  const add = (kind: string, at = blocks.length) => {
    const [type, style] = kind.split(":");
    const [block] = tag([style ? b("list", { style, items: [{ text: "", checked: true }] }) : type === "table" ? b("table", { rows: [["", ""], ["", ""]] }) : b(type)]);
    change([...blocks.slice(0, at), block, ...blocks.slice(at)]);
    setActive(block._k);
    setMenu("");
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
    if (!picked) return setMsg("Sélectionne d'abord du texte.");
    const url = name === "a" ? window.prompt("Adresse du lien", "https://") : "";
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
    setBusy(true);
    setMsg("Vérification auprès de Telegram...");
    try {
      let current = id;
      if (!current) {
        const copy = content.map((k) => plain(k.text)).join("\n").trim();
        const r: any = await api.campaigns.addCreative(campaignId, { copy: copy.slice(0, 900), buttonLabel: "Open", destinationUrl: url, imageUrl: content.find((k) => k.type === "image")?.url ?? null });
        current = r.creatives.at(-1).id as string;
        setId(current);
      }
      await apiFetch(`/advertiser/campaigns/${campaignId}/creatives/${current}/${kind === "save" ? "blocks" : "preview"}`, { method: kind === "save" ? "PUT" : "POST", json, timeoutMs: 60000 });
      setMsg(kind === "save" ? "Publication enregistrée." : "Envoyée sur ton Telegram.");
      await client.invalidateQueries({ queryKey: ["campaign", campaignId] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Échec");
    } finally {
      setBusy(false);
    }
  };
  const upload = async (i: number, file?: File) => {
    if (!file) return;
    setMsg("Envoi de l'image...");
    try {
      patch(i, { url: await api.campaigns.uploadImage(file) });
      setMsg("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Échec");
    }
  };

  const field = (value: unknown, set: (v: string) => void, hint: string) => (
    <input className={inputCls} value={String(value ?? "")} placeholder={hint} aria-label={hint} onChange={(e) => set(e.target.value)} />
  );

  const render = (k: Block, i: number) => {
    const on = active === k._k;
    const key = `${version}-${k._k}`;
    const rich = (value: string, set: (v: string) => void, hint: string, cls = "", enter?: () => void) => (
      <Rich key={key} html={value} hint={hint} className={cls} onChange={set} onEnter={enter} />
    );
    const text = (hint: string, cls = "") => rich(k.text ?? "", (v) => patch(i, { text: v }), hint, cls, () => add("paragraph", i + 1));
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
              <input className={`${bare} min-h-9`} autoFocus={on && !x.text} value={x.text} placeholder="Élément"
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
              <td key={c} className="border border-border p-1"><input className={`${bare} min-h-8`} value={cell} placeholder="Case"
                onChange={(e) => patch(i, { rows: k.rows.map((y: string[], a: number) => (a === r ? y.map((z, d) => (d === c ? e.target.value : z)) : y)) })} /></td>
            ))}</tr>
          ))}</tbody></table>
          {on && <div className="flex gap-2">
            <button type="button" className={btnGhost} onClick={() => patch(i, { rows: [...k.rows, k.rows[0].map(() => "")] })}>Ligne en plus</button>
            <button type="button" className={btnGhost} onClick={() => patch(i, { rows: k.rows.map((y: string[]) => [...y, ""]) })}>Colonne en plus</button>
          </div>}
        </div>
      );
      case "details": return (
        <div className="rounded-lg border border-border p-3">
          <input className={`${bare} font-semibold`} value={k.title} placeholder="Titre du bloc repliable" onChange={(e) => patch(i, { title: e.target.value })} />
          {rich(k.blocks[0]?.text ?? "", (v) => patch(i, { blocks: [{ type: "paragraph", text: v }] }), "Contenu caché")}
        </div>
      );
      case "image": return (
        <div className="space-y-2">
          {k.url ? <img src={k.url} alt="" className="w-full rounded-lg" /> : (
            <label className="flex h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-subtle">
              <Image className="h-6 w-6" />Choisir une image
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => upload(i, e.target.files?.[0])} />
            </label>
          )}
          <input className={`${bare} text-[13px] italic text-subtle`} value={k.caption ?? ""} placeholder="Ajouter une légende" onChange={(e) => patch(i, { caption: e.target.value })} />
        </div>
      );
      case "video": case "audio": case "document": return field(k.url, (url) => patch(i, { url }), `${NAMES[k.type]} : colle son adresse https://`);
      case "collage": case "slideshow": return (
        <textarea className={`${inputCls} min-h-24 py-2`} placeholder="Une adresse d'image ou de vidéo par ligne" value={k.media.map((m: Block) => m.url).join("\n")}
          onChange={(e) => patch(i, { media: lines(e.target.value).map((url) => ({ type: /\.(mp4|gif)$/i.test(url) ? "video" : "image", url })) })} />
      );
      case "map": return <div className="grid grid-cols-2 gap-2">{field(k.lat, (lat) => patch(i, { lat }), "Latitude")}{field(k.long, (long) => patch(i, { long }), "Longitude")}</div>;
      default: {
        const set = (n: number, p: Block) => patch(i, { buttons: k.buttons.map((x: Block, m: number) => (m === n ? { ...x, ...p } : x)) });
        return (
          <div className="space-y-3">
            <div className="flex gap-2">{k.buttons.map((x: Block, n: number) => (
              <span key={n} className={`min-h-10 flex-1 rounded-xl px-2 py-2 text-center font-semibold text-white ${COLORS[x.color]}`}>{x.label || "Bouton"}</span>
            ))}</div>
            {on && k.buttons.map((x: Block, n: number) => (
              <div key={n} className="space-y-2 rounded-xl bg-background p-3">
                {field(x.label, (v) => set(n, { label: v }), "Nom du bouton")}
                {x.kind === "copy" ? field(x.text, (text) => set(n, { text }), "Texte à copier") : field(x.url, (url) => set(n, { url }), "Lien https://")}
                <div className="flex items-center gap-3">
                  {Object.keys(COLORS).map((c) => <button key={c} type="button" aria-label={c} onClick={() => set(n, { color: c })} className={`h-9 w-9 rounded-full ${COLORS[c]} ${x.color === c ? "ring-2 ring-foreground" : ""}`} />)}
                  <button type="button" className="ml-auto text-[13px] text-primary" onClick={() => set(n, { kind: x.kind === "copy" ? "url" : "copy" })}>{x.kind === "copy" ? "Ouvrir un lien" : "Copier un texte"}</button>
                </div>
              </div>
            ))}
            {on && <button type="button" className={btnGhost} onClick={() => patch(i, { buttons: [...k.buttons, make("buttons").buttons[0]] })}><Plus className="h-4 w-4" />Bouton à côté</button>}
          </div>
        );
      }
    }
  };

  const tool = "flex h-11 min-w-11 shrink-0 items-center justify-center rounded-xl px-2 text-[14px] font-semibold disabled:opacity-40";
  const pop = "flex min-h-11 w-full items-center px-4 text-left text-[15px]";
  return createPortal(
    <div className="fixed inset-0 z-[200] flex flex-col bg-background text-foreground" role="dialog" aria-modal="true" aria-label="Éditeur de publication">
      <header className="flex items-center gap-1 border-b border-border px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button type="button" className={tool} aria-label="Fermer" onClick={() => { if (!past.current.length || msg === "Publication enregistrée." || window.confirm("Quitter sans enregistrer ?")) onClose(); }}><X className="h-5 w-5" /></button>
        <button type="button" className={tool} aria-label="Annuler" disabled={!past.current.length} onClick={() => travel(past, future)}><Undo2 className="h-5 w-5" /></button>
        <button type="button" className={`${tool} mr-auto`} aria-label="Rétablir" disabled={!future.current.length} onClick={() => travel(future, past)}><Redo2 className="h-5 w-5" /></button>
        <button type="button" className={tool} aria-label="Recevoir sur Telegram" disabled={busy || !blocks.length} onClick={() => run("preview")}><Send className="h-5 w-5" /></button>
        <button type="button" className={btnPrimary} disabled={busy || !blocks.length} onClick={() => run("save")}>Enregistrer</button>
      </header>
      {msg && <p role="status" className="border-b border-border px-4 py-2 text-[13px]">{msg}</p>}
      <main className="flex-1 overflow-y-auto px-4 py-4">
        <div className={`mx-auto max-w-xl space-y-3 ${card ? "border-l-4 border-primary pl-3" : ""}`}>
          {blocks.map((k, i) => (
            <div key={k._k} onFocus={() => setActive(k._k)} onClick={() => { setActive(k._k); setMenu(""); }}>
              {render(k, i)}
              {active === k._k && (
                <div className="mt-1 flex items-center justify-end gap-1 text-subtle">
                  <span className="mr-auto text-[11px]">{NAMES[k.type]}</span>
                  <button type="button" className={tool} aria-label="Monter" disabled={!i} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" className={tool} aria-label="Descendre" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" className={`${tool} text-danger`} aria-label="Supprimer" onClick={() => change(blocks.filter((x) => x._k !== k._k))}><Trash2 className="h-4 w-4" /></button>
                </div>
              )}
            </div>
          ))}
          <p className="text-[12px] text-primary">Sponsorisé via AdsKinz</p>
        </div>
      </main>
      <footer className="relative border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]" onMouseDown={(e) => e.preventDefault()}>
        {menu && (
          <div className="absolute bottom-full left-3 mb-2 max-h-[50vh] w-64 overflow-y-auto rounded-2xl border border-border bg-surface py-1 shadow-xl">
            {menu === "models"
              ? Object.entries(TEMPLATES).map(([name, build]) => <button key={name} type="button" className={pop} onClick={() => { if (window.confirm("Remplacer le contenu actuel ?")) { change(tag(build())); setCard(name === "Carte"); setVersion((v) => v + 1); } setMenu(""); }}>{name}</button>)
              : MENUS[menu].types.map((t) => <button key={t} type="button" className={pop} onClick={() => add(t)}>{label(t)}</button>)}
          </div>
        )}
        <div className="flex overflow-x-auto px-1">
          {[["bold", "G"], ["italic", "I"], ["underline", "S"], ["strikeThrough", "Barré"], ["a", "Lien"], ["mark", "Surligner"], ["tg-spoiler", "Masquer"], ["code", "Code"], ["sup", "Exposant"], ["sub", "Indice"]].map(([name, text]) => (
            <button key={name} type="button" className={tool} aria-label={name} onClick={() => format(name)}>{text}</button>
          ))}
        </div>
        <div className="flex justify-around px-1 pb-1">
          {[...Object.entries(MENUS), ["models", { label: "Modèles", icon: LayoutTemplate }] as const].map(([name, m]) => (
            <button key={name} type="button" className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] ${menu === name ? "text-primary" : ""}`} onClick={() => setMenu(menu === name ? "" : name)}>
              <m.icon className="h-5 w-5" />{m.label}
            </button>
          ))}
        </div>
      </footer>
    </div>,
    document.body,
  );
}
