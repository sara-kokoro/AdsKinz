import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { CATEGORIES, LANGUAGES, LIMITS } from "@/lib/constants";
import type { CampaignFormat } from "@/lib/api/types";
import { t, getLang } from "@/i18n";
import { RichEditor } from "@/components/app/RichEditor";
import { apiFetch } from "@/lib/api/client";

type Draft = { blocks: any[] | null };
const emptyDraft = (): Draft => ({ blocks: null });
/** Texte, image et boutons d'une publication en blocs. */
function read(blocks: any[] | null) {
  const list = blocks?.[0]?.blocks ?? blocks ?? [];
  const plain = (s: string) => new DOMParser().parseFromString(s, "text/html").body.textContent ?? "";
  const copy = list.flatMap((k: any) => [k.text, k.title, ...(k.items ?? []).map((i: any) => i.text), ...(k.rows ?? []).flat()]).filter(Boolean).map((s: string) => plain(s)).join("\n").trim();
  return { copy: copy.slice(0, 900), imageUrl: (list.find((k: any) => k.type === "image")?.url ?? null) as string | null };
}

export const Route = createFileRoute("/app/campagne/nouvelle")({ component: New });

type Target = "channel" | "bot" | "website";

// Images de public/networks (ou de public/) ; sans fichier, une initiale s'affiche.
function TargetImage({ name }: { name: string }) {
  const [tries, setTries] = useState(0);
  const sources = [`/networks/${name}.png`, `/${name}.png`];
  if (tries >= sources.length) return <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-background font-bold uppercase">{name[0]}</span>;
  return <img src={sources[tries]} alt="" className="h-12 w-12 rounded-xl object-contain" onError={() => setTries(tries + 1)} />;
}

function New() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [format, setFormat] = useState<CampaignFormat>("mixed");
  const [url, setUrl] = useState("");
  const [lang, setLang] = useState<string>("all");
  const [cat, setCat] = useState<string | null>(null);
  const [ads, setAds] = useState<Draft[]>([emptyDraft()]);
  const [editing, setEditing] = useState<number | null>(null);
  const [budget, setBudget] = useState("");
  const [cpmInput, setCpm] = useState("");
  const [cpc, setCpc] = useState("0.013");
  const en = getLang() === "en";
  const [err, setErr] = useState("");
  const [step, setStep] = useState(1);
  const [target, setTarget] = useState<Target | null>(null);
  const link = url.trim().replace(/^@/, "https://t.me/").replace(/^t\.me\//, "https://t.me/");
  const [settled, setSettled] = useState("");
  useEffect(() => { const id = setTimeout(() => setSettled(link), 600); return () => clearTimeout(id); }, [link]);
  const isTelegram = /^https:\/\/(t|telegram)\.me\/.{3,}/.test(link);
  const preview = useQuery({ queryKey: ["link-preview", settled], queryFn: () => api.campaigns.linkPreview(settled), enabled: target !== "website" && /^https:\/\/(t|telegram)\.me\/.{3,}/.test(settled), retry: false, staleTime: 300_000 });
  const found = target !== "website" && preview.data?.found && settled === link ? preview.data : null;
  useEffect(() => { if (found?.title) setName((n) => n || found.title!.slice(0, 160)); }, [found?.title]);
  const next = () => {
    if (step === 1 && (!target || (target === "website" ? !/^https?:\/\/.+\..+/.test(link) : !isTelegram)))
      return setErr(!target ? (en ? "Choose what to promote." : "Choisis ce que tu veux promouvoir.") : t("camp.theLinkMustStart"));
    if (step === 3) {
      if (name.trim().length < 3) return setErr(t("camp.enterANameOf"));
      if (ads.some((d) => read(d.blocks).copy.length < LIMITS.minAdTextLength)) return setErr(t("camp.adTextMin", { min: LIMITS.minAdTextLength }));
    }
    setErr("");
    setStep(step + 1);
  };
  const create = useApiMutation(async (v: { body: Parameters<typeof api.campaigns.create>[0]; budget: number }) => {
    const c: any = await api.campaigns.create(v.body);
    // Les blocs avant la recharge : la diffusion ne doit pas partir sans la mise en page.
    for (const [i, d] of ads.entries()) {
      await apiFetch(`/advertiser/campaigns/${c.id}/creatives/${c.creatives[i].id}/blocks`, { method: "PUT", json: { blocks: d.blocks }, timeoutMs: 60000 })
        .catch((e) => { v.budget = 0; toast.error(e.message); });
    }
    // La campagne existe déjà : un solde insuffisant ne doit pas la faire échouer.
    if (v.budget > 0) return api.campaigns.fund(c.id, v.budget).catch(() => { toast.error(t("x.notFunded")); return c; });
    return c;
  }, {
    invalidate: [["campaigns"], ["wallet"]], success: t("camp.campaignCreated"),
    onSuccess: (c) => navigate({ to: "/app/campagne/$id", params: { id: c.id } }),
  });
  const submit = () => {
    const b = Number(budget);
    if (name.trim().length < 3) return setErr(t("camp.enterANameOf"));
    if (!/^https?:\/\//.test(link)) return setErr(t("camp.theLinkMustStart"));
    if (ads.some((d) => read(d.blocks).copy.length < LIMITS.minAdTextLength)) return setErr(t("camp.adTextMin", { min: LIMITS.minAdTextLength }));
    if (b !== 0 && !(b >= LIMITS.minCampaignTopUp)) return setErr(`Budget minimum : $${LIMITS.minCampaignTopUp}.`);
    const cpmMin = format === "channel" ? 0.5 : 0.8;
    const cpm = cpmInput === "" ? cpmMin : Number(cpmInput);
    if (!(cpm >= cpmMin && cpm <= 10)) return setErr(en ? `CPM must be between $${cpmMin} and $10.` : `Le CPM doit être entre ${cpmMin} $ et 10 $.`);
    if (!(Number(cpc) >= 0.01 && Number(cpc) <= 1)) return setErr(en ? "CPC must be between $0.010 and $1." : "Le CPC doit être entre 0,010 $ et 1 $.");
    setErr("");
    create.mutate({
      budget: b,
      body: {
        name,
        format,
        language: lang,
        category: cat,
        cpm,
        cpc: Number(cpc),
        creatives: ads.map((d) => ({ ...read(d.blocks), buttonLabel: "Open", destinationUrl: link })),
      },
    });
  };
  const chip = (on: boolean) => `pressable rounded-full border px-3 py-1.5 text-[13px] ${on ? "border-primary bg-primary/15 text-primary" : "border-border bg-surface text-muted-foreground"}`;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("camp.newCampaign")} backTo="/app/campagne" />
      <p className="text-[12px] text-subtle">{en ? "Step" : "Étape"} {step} / 5</p>
      <div className="h-1 rounded-full bg-surface"><div className="h-1 rounded-full bg-primary" style={{ width: `${step * 20}%` }} /></div>
      {step === 1 && (
        <div className={`${card} space-y-3`}>
          <p className="text-[14px] font-semibold">{en ? "What do you want to promote?" : "Tu veux faire la pub de quoi ?"}</p>
          {([["channel", "telegram", en ? "Telegram channel" : "Canal Telegram"], ["bot", "bot", "Mini App / Bot Telegram"], ["website", "website", en ? "Other link (website)" : "Autre lien (site)"]] as const).map(([id, image, label]) => (
            <button key={id} onClick={() => { setTarget(id); setUrl(""); setName(""); setErr(""); }} className={`pressable flex w-full items-center gap-3 rounded-2xl border p-3 text-left font-semibold ${target === id ? "border-primary bg-primary/10" : "border-border"}`}><TargetImage name={image} />{label}</button>
          ))}
          {target && <label className="block text-[13px] font-semibold">{t("camp.destinationLink")}<input className={`${inputCls} mt-1`} autoCapitalize="none" autoCorrect="off" placeholder={target === "website" ? "https://monsite.com" : target === "bot" ? "https://t.me/mon_bot" : "https://t.me/mon_canal"} value={url} onChange={(e) => { setUrl(e.target.value); setName(""); }} /></label>}
          {preview.isFetching && <p className="text-[12px] text-subtle">…</p>}
          {found && (
            <div className="flex items-center gap-3 rounded-2xl bg-background p-3">
              {found.logo && <img src={found.logo} alt="" className="h-12 w-12 rounded-full object-cover" />}
              <p className="font-semibold">{found.title}</p>
            </div>
          )}
        </div>
      )}
      {step === 2 && (
        <div className={`${card} space-y-3`}>
          {([["mixed", en ? "Mixed" : "Mixte", en ? "Channel posts + interstitials, for more reach" : "Posts de chaîne + interstitiels, pour plus de portée"], ["channel", t("camp.channelPost"), ""], ["interstitial", t("camp.interstitial"), ""]] as const).map(([id, label, hint]) => (
            <button key={id} disabled={id === "interstitial"} onClick={() => setFormat(id)} className={`pressable flex w-full items-center gap-2 rounded-2xl border p-4 text-left disabled:opacity-50 ${format === id ? "border-primary bg-primary/10" : "border-border"}`}>
              <span className="flex-1"><span className="block font-semibold">{label}</span>{hint && <span className="block text-[12px] text-subtle">{hint}</span>}</span>
              {id === "mixed" && <span className="rounded-full bg-primary/15 px-2 py-1 text-[11px] text-primary">{en ? "Recommended" : "Recommandé"}</span>}
              {id === "interstitial" && <span className="rounded-full bg-background px-2 py-1 text-[11px]">{en ? "Coming soon" : "Bientôt"}</span>}
            </button>
          ))}
        </div>
      )}
      {step === 3 && <>
        <div className={card}><label className="block text-[13px] font-semibold">{t("camp.name")}<input className={`${inputCls} mt-1`} value={name} onChange={(e) => setName(e.target.value)} /></label></div>
      {ads.map((d, i) => (
        <div key={i} className={`${card} space-y-3`}>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold">{t("x.creative", { n: i + 1 })}</p>
            {i > 0 && <button className="text-[13px] font-semibold text-danger" onClick={() => setAds(ads.filter((_, j) => j !== i))}>{t("common.delete")}</button>}
          </div>
          {d.blocks && <p className="line-clamp-4 whitespace-pre-line text-[13px] text-subtle">{read(d.blocks).copy}</p>}
          <button type="button" className={`${btnPrimary} w-full`} onClick={() => setEditing(i)}>{d.blocks ? (en ? "Edit the post" : "Modifier la publication") : en ? "Write the post" : "Écrire la publication"}</button>
        </div>
      ))}
      {editing !== null && (
        <RichEditor campaignId="" creativeId={null} fallbackUrl={link} draft={ads[editing].blocks}
          onDraft={(blocks) => setAds((all) => all.map((x, j) => (j === editing ? { blocks } : x)))} onClose={() => setEditing(null)} />
      )}
      {ads.length < LIMITS.maxCreatives && <button className={`${btnGhost} w-full`} onClick={() => setAds([...ads, emptyDraft()])}>{t("x.addCreative")}</button>}
      </>}
      {step === 4 && (
      <div className={`${card} space-y-3`}>
        <p className="text-[13px] font-semibold">{t("camp.targetLanguage")}</p>
        <div className="flex flex-wrap gap-2">{LANGUAGES.map((l) => <button key={l.code} className={chip(lang === l.code)} onClick={() => setLang(l.code)}>{l.label}</button>)}</div>
        <p className="text-[13px] font-semibold">{t("camp.topicOptionalNoneAll")}</p>
        <div className="flex flex-wrap gap-2">
          <button className={chip(cat === null)} onClick={() => setCat(null)}>{t("camp.all")}</button>
          {CATEGORIES.map((c) => <button key={c.code} className={chip(cat === c.code)} onClick={() => setCat(c.code)}>{c.label}</button>)}
        </div>
        {cat && <p className="mt-2 text-[12px] text-subtle">{getLang() === "en" ? "If this category has fewer than 15 channels, your ad is shown in all categories, adult channels included." : "Si cette catégorie compte moins de 15 canaux, ta pub est diffusée dans toutes les catégories, canaux adultes compris."}</p>}
      </div>
      )}
      {step === 5 && <>
      <div className={`${card} grid grid-cols-2 gap-3`}>
        <label className="block text-[13px] font-semibold">{en ? "CPM ($ per 1,000 views)" : "CPM ($ pour 1 000 vues)"}<input type="number" inputMode="decimal" step="0.01" className={`${inputCls} num mt-1`} value={cpmInput} placeholder={format === "channel" ? "0.50" : "0.80"} onChange={(e) => setCpm(e.target.value)} /></label>
        <label className="block text-[13px] font-semibold">{en ? "CPC ($ per click)" : "CPC ($ par clic)"}<input type="number" inputMode="decimal" step="0.001" className={`${inputCls} num mt-1`} value={cpc} onChange={(e) => setCpc(e.target.value)} /></label>
      </div>
      <div className={`${card} space-y-2`}>
        <label className="block text-[13px] font-semibold">{t("camp.budgetUsdTakenFrom")}<input type="number" inputMode="decimal" className={`${inputCls} num mt-1`} value={budget} placeholder="0" onChange={(e) => setBudget(e.target.value)} /></label>
        <p className="text-[12px] text-subtle">{t("x.budgetOptional")}</p>
      </div>
      </>}
      {err && <p className="text-[13px] text-danger">{err}</p>}
      <div className="flex gap-2">
        {step > 1 && <button className={btnGhost} onClick={() => { setErr(""); setStep(step - 1); }}>{t("common.back")}</button>}
        {step < 5 ? <button className={`${btnPrimary} flex-1`} onClick={next}>{en ? "Next" : "Suivant"}</button>
          : <button disabled={create.isPending} onClick={submit} className={`${btnPrimary} flex-1`}>{create.isPending ? t("camp.creating") : t("x.createCampaign")}</button>}
      </div>
    </div>
  );
}
