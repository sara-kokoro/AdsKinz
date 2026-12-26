import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { AlertTriangle, Loader2, Plus, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { meKey } from "@/lib/auth";
import { btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { StartTimes, fitTimes, toSlots } from "@/components/app/StartTimes";
import { TelegramLogin } from "@/components/public/TelegramLogin";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CATEGORIES, LANGUAGES, LIMITS, POSTING_BOT } from "@/lib/constants";
import { fmtInt } from "@/lib/format";
import type { TelegramUser } from "@/lib/telegram";
import { t } from "@/i18n";

const ADD_BOT_URL = `https://t.me/${POSTING_BOT}?startchannel&admin=post_messages+delete_messages+invite_users`;

export function PrivateChannel({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState(true);
  const [agreed, setAgreed] = useState(false);
  const [chatId, setChatId] = useState("");
  const [chosenLanguage, setLanguage] = useState("");
  const [picked, setPicked] = useState("");
  const [ads, setAds] = useState(1);
  const [times, setTimes] = useState(() => fitTimes([], 1));
  const [consent, setConsent] = useState(false);

  // Rafraîchi toutes les 4 s : le canal apparaît dès que le bot est ajouté.
  const list = useQuery({ queryKey: ["private-channels"], queryFn: api.privateChannels.list, refetchInterval: chatId ? false : 4000 });
  const preview = useQuery({ queryKey: ["private-channel", chatId], queryFn: () => api.privateChannels.preview(chatId), enabled: !!chatId, staleTime: 60_000, retry: false });
  const info = preview.data;
  const language = chosenLanguage || info?.suggestedLanguage || "fr";
  const category = picked || info?.suggestedCategory || "other";

  const link = useApiMutation((u: TelegramUser) => api.auth.linkTelegram(u as unknown as Record<string, string | number>), {
    success: t("sec.telegramLinked"),
    onSuccess: (u) => { qc.setQueryData(meKey, u); void qc.invalidateQueries({ queryKey: ["private-channels"] }); },
  });
  const onTelegram = useCallback((u: TelegramUser) => link.mutate(u), [link]);
  const create = useApiMutation(api.privateChannels.create, {
    invalidate: [["channels"]],
    success: t("chan.channelSubmittedForReview"),
    onSuccess: (c) => navigate({ to: "/app/gere/chaine/$channelId", params: { channelId: c.id } }),
  });

  if (list.isError) return <div className={card}><button className={btnPrimary} onClick={() => list.refetch()}>{t("priv.retry")}</button></div>;
  if (!list.data) return <Loader2 className="mx-auto h-6 w-6 animate-spin" />;

  if (!list.data.telegramLinked)
    return (
      <>
        <div className="flex gap-2">
          <button className={btnGhost} onClick={onClose}>{t("common.back")}</button>
          <button className={btnPrimary} onClick={() => setDialog(true)}>{t("priv.linkButton")}</button>
        </div>
        <Dialog open={dialog} onOpenChange={setDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("priv.linkTitle")}</DialogTitle>
              <DialogDescription>{t("priv.linkWhy")}</DialogDescription>
            </DialogHeader>
            {agreed ? <TelegramLogin onAuth={onTelegram} /> : <button className={btnPrimary} onClick={() => setAgreed(true)}>{t("priv.agree")}</button>}
          </DialogContent>
        </Dialog>
      </>
    );

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-3`}>
        <p className="text-[13px] text-muted-foreground">{t("priv.howTo")}</p>
        <a className={`${btnPrimary} w-full`} href={ADD_BOT_URL} target="_blank" rel="noopener noreferrer"><Plus className="h-4 w-4" />{t("priv.addBot")}</a>
        {list.data.items.length === 0 && <p className="flex items-center gap-2 text-[12px] text-subtle"><Loader2 className="h-4 w-4 animate-spin" />{t("priv.waiting")}</p>}
        {list.data.items.map((c) => (
          <button key={c.chatId} onClick={() => { setChatId(c.chatId); setPicked(""); setLanguage(""); }} className={`w-full rounded-xl border p-3 text-left text-[14px] font-semibold ${chatId === c.chatId ? "border-primary bg-primary/10" : "border-border"}`}>{c.title}</button>
        ))}
      </div>

      {preview.isFetching && <p className="flex items-center gap-2 text-[12px] text-subtle"><Loader2 className="h-4 w-4 animate-spin" />{t("priv.analysing")}</p>}
      {preview.isError && <p className="text-[12px] text-danger">{preview.error.message}</p>}

      {info && (
        <div className={`${card} space-y-4`}>
          <div className="flex items-center gap-3">
            {info.photo && <img src={info.photo} alt="" className="h-14 w-14 rounded-2xl object-cover" />}
            <div><p className="font-bold">{info.title}</p><p className="text-[12px] text-subtle">{t("ui.subscribersN", { n: fmtInt(info.subscribers ?? 0) })}</p></div>
          </div>
          {!info.botReady && <p className="flex gap-2 text-[12px] text-warning"><AlertTriangle className="h-4 w-4 shrink-0" />{t("priv.rights")} <button className="underline" onClick={() => preview.refetch()}>{t("priv.retry")}</button></p>}
          {(info.subscribers ?? 0) < info.minSubscribers && <p className="text-[12px] text-danger">{t("chan.needMinSubs", { min: fmtInt(info.minSubscribers), n: fmtInt(info.subscribers ?? 0) })}</p>}
          <div className="grid grid-cols-2 gap-3">
            <select aria-label={t("chan.language")} className={inputCls} value={language} onChange={(e) => setLanguage(e.target.value)}>{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>
            <select aria-label={t("chan.topic")} className={inputCls} value={category} onChange={(e) => setPicked(e.target.value)}>{CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select>
          </div>
          {info.suggestedCategory && !picked && <p className="text-[12px] text-subtle">{t("priv.suggested")}</p>}
          <label className="block text-[13px] font-semibold">{t("chan.adsPerDay")} <span className="float-right text-primary">{ads} / {LIMITS.maxAdsPerDay}</span><input type="range" min={1} max={LIMITS.maxAdsPerDay} value={ads} onChange={(e) => { const n = Number(e.target.value); setAds(n); setTimes(fitTimes(times, n)); }} className="mt-3 w-full accent-primary" /></label>
          <StartTimes times={times} onChange={setTimes} />
          <label className="flex gap-3 text-[13px]"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t("priv.consent")}</label>
          <button className={`${btnPrimary} w-full`} disabled={!consent || !info.botReady || (info.subscribers ?? 0) < info.minSubscribers || create.isPending} onClick={() => create.mutate({ chatId, language, category, maxAdsPerDay: ads, preferredSlots: toSlots(times), consent })}><ShieldCheck className="h-4 w-4" />{t("chan.submitForReview")}</button>
        </div>
      )}
      <button className={btnGhost} onClick={onClose}>{t("common.back")}</button>
    </div>
  );
}
