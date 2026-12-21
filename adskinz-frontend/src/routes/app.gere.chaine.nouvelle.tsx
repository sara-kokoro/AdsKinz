import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Copy, Loader2, Radio, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { SlotsEditor, countSlots, type Slots } from "@/components/app/SlotsGrid";
import { CATEGORIES, LANGUAGES, LIMITS, POSTING_BOT } from "@/lib/constants";
import { seo } from "@/components/public/PublicShell";
import { fmtInt } from "@/lib/format";
import { getLang, t } from "@/i18n";

export const Route = createFileRoute("/app/gere/chaine/nouvelle")({
  head: () => seo("Ajouter une chaîne — AdsKinz", "Prépare et envoie ta chaîne Telegram pour la monétisation."),
  component: Add,
});

function Add() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [checks, setChecks] = useState([false, false, false]);
  const [link, setLink] = useState("");
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("fr");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [privateLink, setPrivateLink] = useState("");
  const [slots, setSlots] = useState<Slots>({});
  const [ads, setAds] = useState(1);
  const create = useApiMutation(api.channels.create, { invalidate: [["channels"]], success: t("chan.channelSubmittedForReview"), onSuccess: (c) => navigate({ to: "/app/gere/chaine/$channelId", params: { channelId: c.id } }) });
  const normalizedLink = link.trim().startsWith("t.me/") ? `https://${link.trim()}` : link.trim();
  const linkValid = /^https:\/\/t\.me\/[A-Za-z0-9_]{4,}$/.test(normalizedLink);
  // Dès que le lien est valide, on lit le canal sur Telegram (nom, photo, abonnés, doublon).
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(linkValid ? normalizedLink : ""), 600);
    return () => clearTimeout(t);
  }, [normalizedLink, linkValid]);
  const lookup = useQuery({ queryKey: ["channel-lookup", debounced], queryFn: () => api.channels.lookup(debounced), enabled: !!debounced, staleTime: 30_000, retry: false });
  const info = lookup.data?.found ? lookup.data : null;
  useEffect(() => {
    if (info?.title) setTitle(info.title);
  }, [info?.title]);
  const blocked = !!info && (info.alreadyAdded || !info.meetsMinimum);
  const infoValid = linkValid && !lookup.isFetching && !blocked && (info ? true : title.trim().length >= 5);
  const ready = checks.every(Boolean);
  const requirements = [t("chan.reqSubs", { min: LIMITS.minChannelSubscribers }), t("chan.reqBotAdmin", { bot: POSTING_BOT }), t("chan.itCanPostAnd")];
  return (
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <PageHeader eyebrow={t("chan.stepOf", { step })} title={t("chan.addAChannel")} subtitle={t("chan.threeQuickStepsBefore")} backTo="/app/gere" />
      <div className="mb-6 flex gap-2">{[1, 2, 3].map((n) => <div key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? "gradient-brand" : "bg-surface-hover"}`} />)}</div>
      {step === 1 && <div className="space-y-4">
        <div className="hero-panel rounded-[28px] p-6 text-primary-foreground"><Radio className="h-7 w-7" /><h2 className="mt-4 font-display text-[24px] font-bold">{t("chan.prepareYourChannel")}</h2><p className="mt-2 text-[13px] leading-relaxed opacity-85">{t("chan.tgPath", { bot: POSTING_BOT })}</p><button onClick={() => navigator.clipboard.writeText(`@${POSTING_BOT}`).then(() => toast.success(t("chan.botNameCopied")))} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary-foreground/15 px-3 text-[12px] font-semibold"><Copy className="h-4 w-4" />{t("chan.copyBot", { bot: POSTING_BOT })}</button></div>
        <div className={`${card} space-y-3`}>{requirements.map((text, i) => <button key={text} onClick={() => setChecks(checks.map((v, j) => j === i ? !v : v))} className="flex w-full items-center gap-3 text-left"><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${checks[i] ? "border-success bg-success text-primary-foreground" : "border-border bg-background"}`}>{checks[i] && <Check className="h-4 w-4" />}</span><span className="text-[14px]">{text}</span></button>)}</div>
        <button disabled={!ready} onClick={() => setStep(2)} className={`${btnPrimary} w-full`}>{t("common.continue")} <ArrowRight className="h-4 w-4" /></button>
      </div>}
      {step === 2 && <div className="space-y-4">
        <div className={`${card} space-y-4`}><label className="block text-[13px] font-semibold">{t("chan.publicLink")}<input className={`${inputCls} mt-2`} placeholder="t.me/machaine" value={link} onChange={(e) => setLink(e.target.value)} autoCapitalize="none" autoCorrect="off" /></label>
          {lookup.isFetching && <p className="flex items-center gap-2 text-[12px] text-subtle"><Loader2 className="h-4 w-4 animate-spin" />{t("chan.readingTheChannelFrom")}</p>}
          {lookup.data && !lookup.data.found && <p className="text-[12px] text-subtle">{t("chan.channelNotFoundYet")}</p>}
          {info && <div className="rounded-2xl border border-border bg-background/60 p-4"><div className="flex items-center gap-3">{info.photo ? <img src={info.photo} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" /> : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl gradient-brand font-display text-[20px] font-bold text-primary-foreground">{(info.title ?? "?").charAt(0)}</span>}<div className="min-w-0"><p className="truncate text-[15px] font-bold">{info.title}</p><p className="num text-[12px] text-subtle">{t("ui.subscribersN", { n: fmtInt(info.subscribers) })}{info.username ? ` · ${info.username}` : ""}</p></div></div>
            {info.alreadyAdded && <p className="mt-3 flex items-start gap-2 text-[12px] text-danger"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{info.addedByYou ? t("chan.youVeAlreadyAdded") : t("chan.thisChannelIsAlready")}</p>}
            {!info.alreadyAdded && !info.meetsMinimum && <p className="mt-3 flex items-start gap-2 text-[12px] text-danger"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{t("chan.needMinSubs", { min: fmtInt(info.minSubscribers), n: fmtInt(info.subscribers) })}</p>}
            {!info.alreadyAdded && info.meetsMinimum && (info.botIsAdmin && info.botCanPost && info.botCanDelete ? <p className="mt-3 flex items-center gap-2 text-[12px] text-success"><Check className="h-4 w-4" />{t("chan.botAdminOk", { bot: POSTING_BOT })}</p> : <p className="mt-3 text-[12px] text-warning">{t("chan.botNotYetAdmin", { bot: POSTING_BOT })}</p>)}</div>}
          <label className="block text-[13px] font-semibold">{t("chan.channelName")}{info?.title ? ` ${t("chan.readFromTelegram")}` : ""}<input className={`${inputCls} mt-2`} placeholder={t("chan.myTelegramChannel")} value={title} onChange={(e) => setTitle(e.target.value)} /></label><div className="grid grid-cols-2 gap-3"><select aria-label={t("chan.language")} className={inputCls} value={language} onChange={(e) => setLanguage(e.target.value)}>{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select><select aria-label={t("chan.topic")} className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">{getLang() === "fr" ? "Catégorie : détection automatique" : "Category: auto-detect"}</option>{CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select></div><label className="block text-[13px] font-semibold">{t("chan.adsPerDay")} <span className="num float-right text-primary">{ads} / {LIMITS.maxAdsPerDay}</span><input type="range" min={0} max={LIMITS.maxAdsPerDay} value={ads} onChange={(e) => setAds(Number(e.target.value))} className="mt-4 w-full accent-primary" /><span className="mt-2 block text-[11px] font-normal text-subtle">{t("chan.duringTheFirst72")}</span></label></div>
        <details className={`${card} group`}>
          <summary className="cursor-pointer list-none text-[14px] font-semibold">{getLang() === "fr" ? "Options avancées (facultatif)" : "Advanced options (optional)"}<span className="mt-0.5 block text-[12px] font-normal text-subtle">{getLang() === "fr" ? "Description, admin du canal, lien privé, horaires de diffusion" : "Description, channel admin, private link, posting hours"}</span></summary>
          <div className="mt-4 space-y-4">
            <label className="block text-[13px] font-semibold">{getLang() === "fr" ? "Description" : "Description"}<textarea maxLength={600} rows={3} className={`${inputCls} mt-2 h-auto py-3`} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
            <label className="block text-[13px] font-semibold">{getLang() === "fr" ? "Pseudo Telegram de l’admin" : "Channel admin Telegram handle"}<input className={`${inputCls} mt-2`} placeholder="@pseudo" value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} autoCapitalize="none" autoCorrect="off" /></label>
            <label className="block text-[13px] font-semibold">{getLang() === "fr" ? "Lien d’invitation privé (secours)" : "Private invite link (fallback)"}<input className={`${inputCls} mt-2`} placeholder="https://t.me/+..." value={privateLink} onChange={(e) => setPrivateLink(e.target.value)} autoCapitalize="none" autoCorrect="off" /></label>
            <div><p className="mb-3 text-[13px] font-semibold">{getLang() === "fr" ? "Horaires de diffusion préférés" : "Preferred posting hours"}</p><SlotsEditor value={slots} onChange={setSlots} /></div>
          </div>
        </details>
        <div className="flex gap-2"><button onClick={() => setStep(1)} className={btnGhost}><ArrowLeft className="h-4 w-4" />{t("common.back")}</button><button disabled={!infoValid} onClick={() => setStep(3)} className={`${btnPrimary} flex-1`}>{t("chan.check")} <ArrowRight className="h-4 w-4" /></button></div>
      </div>}
      {step === 3 && <div className="space-y-4">
        <div className={`${card}`}><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-success/10 text-success"><ShieldCheck className="h-6 w-6" /></span><h2 className="mt-4 font-display text-[22px] font-bold">{t("chan.allSet")}</h2><p className="mt-1 text-[13px] text-subtle">{t("chan.ourTeamWillNow")}</p><dl className="mt-5 space-y-3 border-t border-border pt-4 text-[13px]"><div className="flex justify-between gap-4"><dt className="text-subtle">{t("chan.channel")}</dt><dd className="text-right font-semibold">{title}</dd></div><div className="flex justify-between gap-4"><dt className="text-subtle">{t("chan.link")}</dt><dd className="truncate text-right text-primary">{normalizedLink}</dd></div><div className="flex justify-between gap-4"><dt className="text-subtle">{t("chan.delivery")}</dt><dd className="num font-semibold">{ads} annonce(s) / jour</dd></div>{countSlots(slots) > 0 && <div className="flex justify-between gap-4"><dt className="text-subtle">{getLang() === "fr" ? "Horaires" : "Hours"}</dt><dd className="num text-right font-semibold">{countSlots(slots)} × 30 min</dd></div>}</dl></div>
        <p className="flex items-start gap-2 rounded-2xl bg-primary/10 p-4 text-[12px] text-muted-foreground"><Users className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{t("chan.youLlBeNotified")}</p>
        <div className="flex gap-2"><button onClick={() => setStep(2)} className={btnGhost}><ArrowLeft className="h-4 w-4" />{t("chan.edit")}</button><button disabled={create.isPending} onClick={() => create.mutate({ publicLink: normalizedLink, title: title.trim() || undefined, language, category: category || undefined, adsPerDay: ads, description, adminUsername, privateLink, preferredSlots: slots })} className={`${btnPrimary} flex-1`}>{create.isPending ? t("chan.submitting") : t("chan.submitForReview")}</button></div>
      </div>}
    </div>
  );
}
