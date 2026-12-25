import { adHtmlToPlainText } from "@/lib/sanitize";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { CATEGORIES, LANGUAGES, LIMITS } from "@/lib/constants";
import type { CampaignFormat } from "@/lib/api/types";
import { t, getLang } from "@/i18n";
import { CreativeFields, emptyDraft } from "@/components/app/CreativeFields";

export const Route = createFileRoute("/app/campagne/nouvelle")({ component: New });

function New() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [format, setFormat] = useState<CampaignFormat>("channel");
  const [url, setUrl] = useState("");
  const [lang, setLang] = useState<string>("all");
  const [cat, setCat] = useState<string | null>(null);
  const [ads, setAds] = useState([emptyDraft()]);
  const [budget, setBudget] = useState("");
  const [cpmInput, setCpm] = useState("");
  const [cpc, setCpc] = useState("0.013");
  const en = getLang() === "en";
  const [err, setErr] = useState("");
  const gen = useApiMutation((p: string) => api.campaigns.generateText({ prompt: p }), { onSuccess: (r) => setAds((a) => a.map((d, i) => (i === 0 ? { ...d, copy: r.text } : d))) });
  const create = useApiMutation(async (v: { body: Parameters<typeof api.campaigns.create>[0]; budget: number }) => {
    const c = await api.campaigns.create(v.body);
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
    if (!/^https?:\/\/|^t\.me\//.test(url)) return setErr(t("camp.theLinkMustStart"));
    if (ads.some((d) => adHtmlToPlainText(d.copy).trim().length < LIMITS.minAdTextLength)) return setErr(t("camp.adTextMin", { min: LIMITS.minAdTextLength }));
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
        creatives: ads.map((d) => ({ ...d, destinationUrl: url.startsWith("t.me/") ? `https://${url}` : url })),
      },
    });
  };
  const chip = (on: boolean) => `pressable rounded-full border px-3 py-1.5 text-[13px] ${on ? "border-primary bg-primary/15 text-primary" : "border-border bg-surface text-muted-foreground"}`;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("camp.newCampaign")} backTo="/app/campagne" />
      <div className={`${card} space-y-3`}>
        <label className="block text-[13px] font-semibold">{t("camp.name")}<input className={`${inputCls} mt-1`} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="grid grid-cols-2 gap-2">
          {(["channel", "interstitial"] as const).map((f) => (
            <button key={f} onClick={() => setFormat(f)} className={format === f ? btnPrimary : btnGhost}>{f === "channel" ? t("camp.channelPost") : t("camp.interstitial")}</button>
          ))}
        </div>
        <label className="block text-[13px] font-semibold">{t("camp.destinationLink")}<input className={`${inputCls} mt-1`} placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
      </div>
      <div className={`${card} space-y-3`}>
        <p className="text-[13px] font-semibold">{t("camp.targetLanguage")}</p>
        <div className="flex flex-wrap gap-2">{LANGUAGES.map((l) => <button key={l.code} className={chip(lang === l.code)} onClick={() => setLang(l.code)}>{l.label}</button>)}</div>
        <p className="text-[13px] font-semibold">{t("camp.topicOptionalNoneAll")}</p>
        <div className="flex flex-wrap gap-2">
          <button className={chip(cat === null)} onClick={() => setCat(null)}>{t("camp.all")}</button>
          {CATEGORIES.map((c) => <button key={c.code} className={chip(cat === c.code)} onClick={() => setCat(c.code)}>{c.label}</button>)}
        </div>
      </div>
      {ads.map((d, i) => (
        <div key={i} className={`${card} space-y-3`}>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold">{t("x.creative", { n: i + 1 })}</p>
            {i === 0 ? <button disabled={gen.isPending || !name} onClick={() => gen.mutate(name)} className="pressable inline-flex items-center gap-1 text-[13px] font-semibold text-primary disabled:opacity-50"><Sparkles className="h-4 w-4" />{gen.isPending ? "…" : t("camp.suggestAText")}</button>
              : <button className="text-[13px] font-semibold text-danger" onClick={() => setAds(ads.filter((_, j) => j !== i))}>{t("common.delete")}</button>}
          </div>
          <CreativeFields value={d} onChange={(v) => setAds((all) => all.map((x, j) => (j === i ? v : x)))} />
        </div>
      ))}
      {ads.length < LIMITS.maxCreatives && <button className={`${btnGhost} w-full`} onClick={() => setAds([...ads, emptyDraft()])}>{t("x.addCreative")}</button>}
      <div className={`${card} grid grid-cols-2 gap-3`}>
        <label className="block text-[13px] font-semibold">{en ? "CPM ($ per 1,000 views)" : "CPM ($ pour 1 000 vues)"}<input type="number" inputMode="decimal" step="0.01" className={`${inputCls} num mt-1`} value={cpmInput} placeholder={format === "channel" ? "0.50" : "0.80"} onChange={(e) => setCpm(e.target.value)} /></label>
        <label className="block text-[13px] font-semibold">{en ? "CPC ($ per click)" : "CPC ($ par clic)"}<input type="number" inputMode="decimal" step="0.001" className={`${inputCls} num mt-1`} value={cpc} onChange={(e) => setCpc(e.target.value)} /></label>
      </div>
      <div className={`${card} space-y-2`}>
        <label className="block text-[13px] font-semibold">{t("camp.budgetUsdTakenFrom")}<input type="number" inputMode="decimal" className={`${inputCls} num mt-1`} value={budget} placeholder="0" onChange={(e) => setBudget(e.target.value)} /></label>
        <p className="text-[12px] text-subtle">{t("x.budgetOptional")}</p>
      </div>
      {err && <p className="text-[13px] text-danger">{err}</p>}
      <button disabled={create.isPending} onClick={submit} className={`${btnPrimary} w-full`}>{create.isPending ? t("camp.creating") : t("x.createCampaign")}</button>
    </div>
  );
}
