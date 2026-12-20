import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Copy, Loader2, Radio, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { CATEGORIES, LANGUAGES, LIMITS, POSTING_BOT } from "@/lib/constants";
import { seo } from "@/components/public/PublicShell";
import { fmtInt } from "@/lib/format";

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
  const [category, setCategory] = useState("other");
  const [ads, setAds] = useState(1);
  const create = useApiMutation(api.channels.create, { invalidate: [["channels"]], success: "Chaîne envoyée en vérification", onSuccess: (c) => navigate({ to: "/app/gere/chaine/$channelId", params: { channelId: c.id } }) });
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
  const requirements = [`Ma chaîne a au moins ${LIMITS.minChannelSubscribers} abonnés.`, `@${POSTING_BOT} est administrateur.`, `Il peut publier et supprimer des messages.`];
  return (
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <PageHeader eyebrow={`Étape ${step} sur 3`} title="Ajouter une chaîne" subtitle="Trois petites étapes avant ta première diffusion." backTo="/app/gere" />
      <div className="mb-6 flex gap-2">{[1, 2, 3].map((n) => <div key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? "gradient-brand" : "bg-surface-hover"}`} />)}</div>
      {step === 1 && <div className="space-y-4">
        <div className="hero-panel rounded-[28px] p-6 text-primary-foreground"><Radio className="h-7 w-7" /><h2 className="mt-4 font-display text-[24px] font-bold">Prépare ta chaîne</h2><p className="mt-2 text-[13px] leading-relaxed opacity-85">Dans Telegram : Chaîne → Administrateurs → Ajouter un administrateur → @{POSTING_BOT}.</p><button onClick={() => navigator.clipboard.writeText(`@${POSTING_BOT}`).then(() => toast.success("Nom du bot copié"))} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary-foreground/15 px-3 text-[12px] font-semibold"><Copy className="h-4 w-4" />Copier @{POSTING_BOT}</button></div>
        <div className={`${card} space-y-3`}>{requirements.map((text, i) => <button key={text} onClick={() => setChecks(checks.map((v, j) => j === i ? !v : v))} className="flex w-full items-center gap-3 text-left"><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${checks[i] ? "border-success bg-success text-primary-foreground" : "border-border bg-background"}`}>{checks[i] && <Check className="h-4 w-4" />}</span><span className="text-[14px]">{text}</span></button>)}</div>
        <button disabled={!ready} onClick={() => setStep(2)} className={`${btnPrimary} w-full`}>Continuer <ArrowRight className="h-4 w-4" /></button>
      </div>}
      {step === 2 && <div className="space-y-4">
        <div className={`${card} space-y-4`}><label className="block text-[13px] font-semibold">Lien public<input className={`${inputCls} mt-2`} placeholder="t.me/machaine" value={link} onChange={(e) => setLink(e.target.value)} autoCapitalize="none" autoCorrect="off" /></label>
          {lookup.isFetching && <p className="flex items-center gap-2 text-[12px] text-subtle"><Loader2 className="h-4 w-4 animate-spin" />Lecture de la chaîne sur Telegram…</p>}
          {lookup.data && !lookup.data.found && <p className="text-[12px] text-subtle">Chaîne introuvable pour l'instant. Vérifie le lien, ou saisis le nom à la main : on la relira à l'envoi.</p>}
          {info && <div className="rounded-2xl border border-border bg-background/60 p-4"><div className="flex items-center gap-3">{info.photo ? <img src={info.photo} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" /> : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl gradient-brand font-display text-[20px] font-bold text-primary-foreground">{(info.title ?? "?").charAt(0)}</span>}<div className="min-w-0"><p className="truncate text-[15px] font-bold">{info.title}</p><p className="num text-[12px] text-subtle">{fmtInt(info.subscribers)} abonnés{info.username ? ` · ${info.username}` : ""}</p></div></div>
            {info.alreadyAdded && <p className="mt-3 flex items-start gap-2 text-[12px] text-danger"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{info.addedByYou ? "Tu as déjà ajouté cette chaîne." : "Cette chaîne est déjà sur AdsKinz dans un autre compte. Son propriétaire doit d'abord la retirer."}</p>}
            {!info.alreadyAdded && !info.meetsMinimum && <p className="mt-3 flex items-start gap-2 text-[12px] text-danger"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Il faut au moins {fmtInt(info.minSubscribers)} abonnés (actuellement {fmtInt(info.subscribers)}).</p>}
            {!info.alreadyAdded && info.meetsMinimum && (info.botIsAdmin && info.botCanPost && info.botCanDelete ? <p className="mt-3 flex items-center gap-2 text-[12px] text-success"><Check className="h-4 w-4" />@{POSTING_BOT} est administrateur avec les bons droits.</p> : <p className="mt-3 text-[12px] text-warning">@{POSTING_BOT} n'est pas encore administrateur (publier + supprimer). Tu peux envoyer la chaîne et l'ajouter ensuite.</p>)}</div>}
          <label className="block text-[13px] font-semibold">Nom de la chaîne{info?.title ? " (lu sur Telegram)" : ""}<input className={`${inputCls} mt-2`} placeholder="Ma chaîne Telegram" value={title} onChange={(e) => setTitle(e.target.value)} /></label><div className="grid grid-cols-2 gap-3"><select aria-label="Langue" className={inputCls} value={language} onChange={(e) => setLanguage(e.target.value)}>{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select><select aria-label="Thème" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select></div><label className="block text-[13px] font-semibold">Annonces par jour <span className="num float-right text-primary">{ads} / {LIMITS.maxAdsPerDay}</span><input type="range" min={0} max={LIMITS.maxAdsPerDay} value={ads} onChange={(e) => setAds(Number(e.target.value))} className="mt-4 w-full accent-primary" /><span className="mt-2 block text-[11px] font-normal text-subtle">Pendant les 72 premières heures, la limite est d'une annonce par jour.</span></label></div>
        <div className="flex gap-2"><button onClick={() => setStep(1)} className={btnGhost}><ArrowLeft className="h-4 w-4" />Retour</button><button disabled={!infoValid} onClick={() => setStep(3)} className={`${btnPrimary} flex-1`}>Vérifier <ArrowRight className="h-4 w-4" /></button></div>
      </div>}
      {step === 3 && <div className="space-y-4">
        <div className={`${card}`}><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-success/10 text-success"><ShieldCheck className="h-6 w-6" /></span><h2 className="mt-4 font-display text-[22px] font-bold">Tout est prêt</h2><p className="mt-1 text-[13px] text-subtle">Notre équipe va maintenant vérifier ta chaîne.</p><dl className="mt-5 space-y-3 border-t border-border pt-4 text-[13px]"><div className="flex justify-between gap-4"><dt className="text-subtle">Chaîne</dt><dd className="text-right font-semibold">{title}</dd></div><div className="flex justify-between gap-4"><dt className="text-subtle">Lien</dt><dd className="truncate text-right text-primary">{normalizedLink}</dd></div><div className="flex justify-between gap-4"><dt className="text-subtle">Diffusion</dt><dd className="num font-semibold">{ads} annonce(s) / jour</dd></div></dl></div>
        <p className="flex items-start gap-2 rounded-2xl bg-primary/10 p-4 text-[12px] text-muted-foreground"><Users className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Tu recevras une notification dès que la validation sera terminée.</p>
        <div className="flex gap-2"><button onClick={() => setStep(2)} className={btnGhost}><ArrowLeft className="h-4 w-4" />Modifier</button><button disabled={create.isPending} onClick={() => create.mutate({ publicLink: normalizedLink, title: title.trim() || undefined, language, category, adsPerDay: ads })} className={`${btnPrimary} flex-1`}>{create.isPending ? "Envoi…" : "Envoyer pour validation"}</button></div>
      </div>}
    </div>
  );
}
