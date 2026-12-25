import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowDown, Megaphone, Radio } from "lucide-react";
import { PublicShell, seo } from "@/components/public/PublicShell";
import { btnPrimary } from "@/components/app/PageHeader";
import { card } from "@/components/app/Q";
import { LIMITS, POSTING_BOT } from "@/lib/constants";
import { useT } from "@/i18n";

export const Route = createFileRoute("/guide")({
  head: () => seo("Guide débutant — AdsKinz", "Éditeur, annonceur, CPM : AdsKinz expliqué simplement, étape par étape."),
  component: Guide,
});

function Guide() {
  const { t } = useT();
  const [role, setRole] = useState<"pub" | "adv">("pub");
  const vars = { min: LIMITS.minChannelSubscribers, bot: POSTING_BOT };
  const choice = (r: "pub" | "adv", label: string, Icon: typeof Radio) => (
    <button onClick={() => setRole(r)} aria-pressed={role === r} className={`pressable flex min-h-20 items-center gap-3 rounded-3xl border p-4 text-left font-bold ${role === r ? "border-primary bg-primary/15" : "border-border bg-surface text-muted-foreground"}`}>
      <Icon className="h-6 w-6 shrink-0 text-primary" />{label}
    </button>
  );
  return (
    <PublicShell>
      <div className="mx-auto max-w-2xl px-5 py-10">
        <h1 className="font-display text-[34px] font-bold leading-tight sm:text-[44px]">{t("guide.title")}</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">{t("guide.intro")}</p>
        <div className={`${card} mt-6 text-center`}>
          <p className="text-[13px] text-subtle">{t("guide.flowAdv")}</p>
          <p className="num font-display text-[30px] font-bold">1,00 $</p>
          <ArrowDown className="mx-auto my-2 h-5 w-5 text-primary" />
          <p className="text-[13px] text-subtle">{t("guide.flowPub")}</p>
          <p className="num font-display text-[30px] font-bold text-success">0,70 $</p>
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {choice("pub", t("guide.earn"), Radio)}
          {choice("adv", t("guide.promote"), Megaphone)}
        </div>
        <p className="mt-6 text-[15px] leading-relaxed">{t(role === "pub" ? "guide.whoPub" : "guide.whoAdv")}</p>
        <h2 className="mt-8 text-[20px] font-bold">{t("guide.stepsTitle")}</h2>
        <ol className="mt-3 space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <li key={i} className={`${card} flex gap-4`}>
              <span className="num flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{i}</span>
              <div><p className="font-semibold">{t(`guide.${role}${i}t`)}</p><p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{t(`guide.${role}${i}d`, vars)}</p></div>
            </li>
          ))}
        </ol>
        <Link to="/login" search={{ role: role === "pub" ? "publisher" : "advertiser" }} className={`${btnPrimary} mt-5 w-full`}>{t("guide.go")}</Link>
        <h2 className="mt-10 text-[20px] font-bold">{t("guide.words")}</h2>
        <dl className={`${card} mt-3 space-y-3`}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i}><dt className="font-semibold">{t(`guide.w${i}`)}</dt><dd className="text-[14px] text-muted-foreground">{t(`guide.w${i}d`)}</dd></div>
          ))}
        </dl>
        <h2 className="mt-10 text-[20px] font-bold">{t("guide.faq")}</h2>
        <div className="mt-3 space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <details key={i} className={card}><summary className="cursor-pointer font-semibold">{t(`guide.q${i}`)}</summary><p className="mt-2 text-[14px] text-muted-foreground">{t(`guide.q${i}a`)}</p></details>
          ))}
        </div>
      </div>
    </PublicShell>
  );
}
