import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Code2, Smartphone } from "lucide-react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { seo } from "@/components/public/PublicShell";
import { t } from "@/i18n";

export const Route = createFileRoute("/app/gere/miniapp/nouvelle")({
  head: () => seo("Ajouter une Mini App — AdsKinz", "Enregistre ta Mini App Telegram pour la monétiser avec Kinz-ID."),
  component: NewMiniApp,
});

function NewMiniApp() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const create = useApiMutation(api.miniapps.create, { invalidate: [["miniapps"]], success: t("mapp.miniAppAdded"), onSuccess: (m) => navigate({ to: "/app/gere/miniapp/$miniAppId", params: { miniAppId: m.id } }) });
  const valid = name.trim().length >= 2 && /^https:\/\/.+\..+/.test(url);
  return <div className="mx-auto max-w-2xl animate-fade-in-up"><PageHeader eyebrow="SDK Kinz-ID" title={t("mgmt.addAMiniApp")} subtitle={t("mapp.oneKeyTwoLines")} backTo="/app/gere" />
    <div className="hero-panel mb-5 rounded-[28px] p-6 text-primary-foreground"><Smartphone className="h-7 w-7" /><h2 className="mt-4 font-display text-[23px] font-bold">{t("mapp.yourAppDeservesMore")}</h2><p className="mt-2 text-[13px] opacity-85">{t("mapp.theInterstitialFormatWill")}</p></div>
    <div className={`${card} space-y-4`}><label className="block text-[13px] font-semibold">{t("mapp.miniAppName")}<input className={`${inputCls} mt-2`} placeholder={t("mapp.myTelegramGame")} value={name} onChange={(e) => setName(e.target.value)} /></label><label className="block text-[13px] font-semibold">{t("mapp.publicUrl")}<input className={`${inputCls} mt-2`} placeholder="https://t.me/monbot/app" value={url} onChange={(e) => setUrl(e.target.value)} /></label><div className="flex items-start gap-3 rounded-2xl bg-primary/10 p-4 text-[12px] text-muted-foreground"><Code2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{t("mapp.afterAddingItCopy")}</div><button className={`${btnPrimary} w-full`} disabled={!valid || create.isPending} onClick={() => create.mutate({ name: name.trim(), url: url.trim() })}>{create.isPending ? t("mapp.adding") : t("mapp.addAndGetMy")}<ArrowRight className="h-4 w-4" /></button></div>
  </div>;
}
