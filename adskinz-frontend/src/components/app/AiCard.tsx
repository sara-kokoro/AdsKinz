import { Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles } from "lucide-react";
import { getLang } from "@/i18n";

export function AiCard() {
  return (
    <Link to="/app/ia" className="pressable mb-5 flex items-center gap-3 rounded-2xl border border-primary/30 bg-linear-to-br from-primary/25 to-transparent p-4">
      <Sparkles className="h-6 w-6 text-primary" />
      <span className="flex-1">
        <span className="block font-bold">AdsKinz AI</span>
        <span className="block text-[12px] text-subtle">{getLang() === "en" ? "Write and improve your ads" : "Écris et améliore tes publicités"}</span>
      </span>
      <ArrowRight className="h-4 w-4" />
    </Link>
  );
}
