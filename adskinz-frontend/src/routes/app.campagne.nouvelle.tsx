import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { BUTTON_LABELS, CATEGORIES, LANGUAGES, LIMITS } from "@/lib/constants";
import type { CampaignFormat } from "@/lib/api/types";
import { t } from "@/i18n";

export const Route = createFileRoute("/app/campagne/nouvelle")({ component: New });

function New() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [format, setFormat] = useState<CampaignFormat>("channel");
  const [url, setUrl] = useState("");
  const [lang, setLang] = useState<string>("all");
  const [cat, setCat] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [btn, setBtn] = useState<string>(BUTTON_LABELS[0].value);
  const [budget, setBudget] = useState(String(LIMITS.minCampaignTopUp));
  const [err, setErr] = useState("");
  const gen = useApiMutation((p: string) => api.campaigns.generateText({ prompt: p }), { onSuccess: (r) => setText(r.text) });
  const create = useApiMutation(async (v: { body: Parameters<typeof api.campaigns.create>[0]; budget: number }) => {
    const c = await api.campaigns.create(v.body);
    return api.campaigns.fund(c.id, v.budget);
  }, {
    invalidate: [["campaigns"], ["wallet"]], success: t("camp.campaignCreated"),
    onSuccess: (c) => navigate({ to: "/app/campagne/$id", params: { id: c.id } }),
  });
  const submit = () => {
    const b = Number(budget);
    if (name.trim().length < 3) return setErr(t("camp.enterANameOf"));
    if (!/^https?:\/\/|^t\.me\//.test(url)) return setErr(t("camp.theLinkMustStart"));
    if (text.trim().length < LIMITS.minAdTextLength) return setErr(t("camp.adTextMin", { min: LIMITS.minAdTextLength }));
    if (!(b >= LIMITS.minCampaignTopUp)) return setErr(`Budget minimum : $${LIMITS.minCampaignTopUp}.`);
    setErr("");
    create.mutate({
      budget: b,
      body: {
        name,
        format,
        language: lang,
        category: cat,
        cpm: format === "channel" ? 2 : 1.5,
        cpc: 0.05,
        creatives: [{ copy: text, buttonLabel: btn, destinationUrl: url, imageUrl: null }],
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
      <div className={`${card} space-y-3`}>
        <div className="flex items-center justify-between"><p className="text-[13px] font-semibold">{t("camp.adText")}</p>
          <button disabled={gen.isPending || !name} onClick={() => gen.mutate(name)} className="pressable inline-flex items-center gap-1 text-[13px] font-semibold text-primary disabled:opacity-50"><Sparkles className="h-4 w-4" />{gen.isPending ? "…" : t("camp.suggestAText")}</button>
        </div>
        <textarea className={`${inputCls} h-28 py-2`} maxLength={900} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="text-right text-[11px] text-subtle">{t("camp.charsMin", { n: text.trim().length, min: LIMITS.minAdTextLength })}</p>
        <select className={inputCls} value={btn} onChange={(e) => setBtn(e.target.value)}>{BUTTON_LABELS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}</select>
      </div>
      <div className={`${card} space-y-2`}>
        <label className="block text-[13px] font-semibold">{t("camp.budgetUsdTakenFrom")}<input type="number" inputMode="decimal" className={`${inputCls} num mt-1`} value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
      </div>
      {err && <p className="text-[13px] text-danger">{err}</p>}
      <button disabled={create.isPending} onClick={submit} className={`${btnPrimary} w-full`}>{create.isPending ? t("camp.creating") : t("camp.launchCampaign")}</button>
    </div>
  );
}
