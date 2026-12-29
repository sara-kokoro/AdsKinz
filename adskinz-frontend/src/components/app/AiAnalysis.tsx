import { useState } from "react";
import { toast } from "sonner";
import { RichEditor } from "@/components/app/RichEditor";
import { Section, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { apiFetch } from "@/lib/api/client";
import { api } from "@/lib/api/endpoints";
import { getLang } from "@/i18n";

type Review = { resume: string; points_forts: string[]; a_ameliorer: string[]; recommandations: string[] };

export function AiAnalysis({ campaigns, pro, onDone }: { campaigns: any[]; pro: boolean; onDone: () => void }) {
  const [applying, setApplying] = useState(false);
  const en = getLang() === "en";
  const L = (fr: string, english: string) => (en ? english : fr);
  const [busy, setBusy] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [image, setImage] = useState("");
  const [campaignId, setCampaignId] = useState("");

  const guard = async (name: string, work: () => Promise<void>) => {
    setBusy(name);
    try {
      await work();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : L("Échec", "Failed"));
    } finally {
      setBusy("");
    }
  };
  const analyze = (kind: "image" | "campaign") => guard(kind, async () => {
    setReview(await apiFetch<Review>("/advertiser/ai/analyze", { method: "POST", json: { kind, imageUrl: image, campaignId: campaignId || null, lang: en ? "en" : "fr" }, timeoutMs: 70000 }));
    onDone();
  });

  if (!pro) return <p className={`${card} text-[13px] text-subtle`}>{L("Les analyses d'image et de campagne font partie d'AdsKinz Pro.", "Image and campaign analysis are part of AdsKinz Pro.")}</p>;

  return (
    <>
      <Section title={L("Analyse d'image", "Image analysis")}>
        <div className={`${card} space-y-3`}>
          {image && <img src={image} alt="" className="w-full rounded-xl" />}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-[13px]"
            onChange={(e) => { const file = e.target.files?.[0]; if (file) guard("upload", async () => setImage(await api.campaigns.uploadImage(file))); }} />
          <button type="button" className={`${btnPrimary} w-full`} disabled={!image || !!busy} onClick={() => analyze("image")}>{busy === "image" || busy === "upload" ? "..." : L("Analyser l'affiche", "Analyze the image")}</button>
        </div>
      </Section>
      <Section title={L("Analyse de campagne", "Campaign analysis")}>
        <div className={`${card} space-y-3`}>
          <select className={inputCls} value={campaignId} onChange={(e) => setCampaignId(e.target.value)} aria-label={L("Campagne", "Campaign")}>
            <option value="">{L("Choisis une campagne", "Pick a campaign")}</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button type="button" className={`${btnPrimary} w-full`} disabled={!campaignId || !!busy} onClick={() => analyze("campaign")}>{busy === "campaign" ? "..." : L("Analyser les résultats", "Analyze results")}</button>
        </div>
      </Section>
      {review && (
        <div className={`${card} space-y-3 text-[13px]`} role="status">
          <p className="text-[14px]">{review.resume}</p>
          {([[L("Points forts", "Strengths"), review.points_forts], [L("À améliorer", "To improve"), review.a_ameliorer], [L("Recommandations", "Recommendations"), review.recommandations]] as const).map(([title, items]) => items.length > 0 && (
            <div key={title}><p className="font-semibold">{title}</p><ul className="list-inside list-disc">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>
          ))}
          {campaignId && campaigns.find((c) => c.id === campaignId)?.creatives?.length > 0 && <button type="button" className={`${btnPrimary} w-full`} onClick={() => setApplying(true)}>{L("Appliquer avec l'IA", "Apply with AI")}</button>}
          {applying && (() => { const c = campaigns.find((x) => x.id === campaignId); return (
            <RichEditor campaignId={c.id} creativeId={c.creatives[0].id} legacy={c.creatives[0]} fallbackUrl={c.destinationUrl ?? ""} onClose={() => setApplying(false)}
              aiBrief={`${L("Applique ces améliorations à ma publicité", "Apply these improvements to my ad")} : ${[...review.a_ameliorer, ...review.recommandations].join(" ; ")}`} />
          ); })()}
          <p className="text-[11px] text-subtle">{L("Avis de l'IA, sans garantie de résultats.", "AI opinion, no guaranteed results.")}</p>
        </div>
      )}
    </>
  );
}
