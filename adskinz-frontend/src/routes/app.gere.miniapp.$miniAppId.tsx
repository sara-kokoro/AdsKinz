import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Code2, Copy, Eye, EyeOff, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { q } from "@/hooks/use-api";
import { PageHeader, Section, StatCard, btnGhost } from "@/components/app/PageHeader";
import { Q, card } from "@/components/app/Q";
import { StatusBadge } from "@/components/app/StatusBadge";
import { fmtInt, fmtUsd } from "@/lib/format";
import { seo } from "@/components/public/PublicShell";

export const Route = createFileRoute("/app/gere/miniapp/$miniAppId")({
  head: () => seo("Intégration Mini App — AdsKinz", "Copie ta clé Kinz-ID et intègre les annonces dans ta Mini App."),
  component: MiniAppDetail,
});

function MiniAppDetail() {
  const { miniAppId } = Route.useParams();
  const app = useQuery(q.miniapp(miniAppId));
  const [visible, setVisible] = useState(false);
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Copié"));
  return <div className="mx-auto max-w-3xl animate-fade-in-up"><PageHeader eyebrow="Mini App" title={app.data?.name ?? "Mini App"} backTo="/app/gere" action={app.data && <StatusBadge status={app.data.status} />} /><Q q={app}>{(m) => {
    const snippet = `<script src="https://adskinz.com/sdk/kinz-id.js" data-key="${m.sdkKey}"></script>\n<script>\n  KinzID.showInterstitial();\n</script>`;
    return <><div className="mb-6 grid grid-cols-2 gap-3"><StatCard label="Vues" value={fmtInt(m.impressions)} icon={Eye} /><StatCard label="Gagné" value={fmtUsd(m.earned)} icon={Smartphone} /></div>
      <Section title="Ta clé Kinz-ID" subtitle="Elle identifie ton application. Ne la publie pas dans un dépôt public."><div className={card}><div className="flex items-center gap-2 rounded-2xl border border-border bg-background p-3"><code className="min-w-0 flex-1 truncate text-[12px] text-muted-foreground">{visible ? m.sdkKey : "•".repeat(28)}</code><button aria-label={visible ? "Masquer la clé" : "Afficher la clé"} onClick={() => setVisible(!visible)} className="pressable p-2 text-subtle">{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button><button aria-label="Copier la clé" onClick={() => copy(m.sdkKey)} className="pressable p-2 text-primary"><Copy className="h-4 w-4" /></button></div></div></Section>
      <Section title="Intégration" action={<Link to="/docs/sdk">Documentation</Link>}><div className={card}><div className="flex items-center gap-2 text-[13px] font-semibold"><Code2 className="h-4 w-4 text-primary" />À coller dans ta Mini App</div><pre className="mt-3 overflow-x-auto rounded-2xl bg-background p-4 text-[11px] leading-relaxed text-muted-foreground"><code>{snippet}</code></pre><button onClick={() => copy(snippet)} className={`${btnGhost} mt-3 w-full`}><Copy className="h-4 w-4" />Copier le snippet</button><p className="mt-4 flex items-start gap-2 text-[12px] text-subtle"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />Dès le premier affichage, l'intégration sera détectée automatiquement.</p></div></Section>
    </>;
  }}</Q></div>;
}
