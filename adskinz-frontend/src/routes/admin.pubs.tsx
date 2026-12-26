import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api/endpoints";
import { useApiMutation } from "@/hooks/use-api";
import { PageHeader, btnGhost, btnPrimary, inputCls } from "@/components/app/PageHeader";
import { Empty, Q, card } from "@/components/app/Q";
import { Pill } from "@/components/admin/ui";

export const Route = createFileRoute("/admin/pubs")({ component: HouseAds });

const initial = {
  title: "Recrutement éditeurs",
  text_fr: "💰 Votre chaîne Telegram peut vous rapporter. Diffusez des publicités avec AdsKinz et soyez payé en USDT.",
  text_en: "💰 Your Telegram channel can earn money. Run ads with AdsKinz and get paid in USDT.",
  image_url: "",
};
const labels = { title: "Nom interne", text_fr: "Texte français", text_en: "Texte anglais", image_url: "Image (lien https, facultatif)" };
const statuses: Record<string, string> = { draft: "Brouillon", running: "En cours", stopped: "Arrêtée", finished: "Terminée" };

function HouseAds() {
  const [form, setForm] = useState(initial);
  const q = useQuery({ queryKey: ["admin", "house-ads"], queryFn: () => api.admin.houseAds(), refetchInterval: 30_000 });
  const create = useApiMutation(() => api.admin.createHouseAd({ ...form, image_url: form.image_url.trim() || null }), { invalidate: [["admin"]], success: "Pub créée" });
  const act = useApiMutation((v: { id: string; action: "start" | "stop" }) => api.admin.houseAdAction(v.id, v.action), { invalidate: [["admin"]], success: "C'est pris en compte" });
  return (
    <>
      <PageHeader title="Nos pubs" subtitle="Auto-promotion dans les chaînes connectées, supprimée après 24 h" />
      <div className={`${card} mb-4 space-y-3`}>
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <label key={k} className="block text-[13px] font-semibold">
            {labels[k]}
            {k.startsWith("text")
              ? <textarea rows={4} className={`${inputCls} mt-1 h-auto py-2`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              : <input className={`${inputCls} mt-1`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />}
          </label>
        ))}
        <button disabled={create.isPending} onClick={() => create.mutate(undefined)} className={`${btnPrimary} w-full`}>Créer la pub</button>
      </div>
      <Q q={q}>
        {(d) =>
          d.items.length === 0 ? <Empty text="Aucune pub pour le moment." /> : (
            <div className="space-y-3">
              {d.items.map((a) => (
                <div key={a.id} className={card}>
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 truncate text-[15px] font-bold">{a.title}</p>
                    <Pill tone="warn">{statuses[a.status] ?? a.status}</Pill>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-[13px]">{a.textFr}</p>
                  <p className="mt-1 text-[12px] text-subtle">{a.posts} publication(s)</p>
                  <button disabled={act.isPending} onClick={() => act.mutate({ id: a.id, action: a.status === "running" ? "stop" : "start" })} className={`${a.status === "running" ? btnGhost : btnPrimary} mt-3 w-full`}>
                    {a.status === "running" ? "Arrêter et supprimer" : "Démarrer"}
                  </button>
                </div>
              ))}
            </div>
          )
        }
      </Q>
    </>
  );
}
