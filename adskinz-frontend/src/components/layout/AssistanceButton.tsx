import { Link } from "@tanstack/react-router";
import { Headphones } from "lucide-react";
import { t } from "@/i18n";

export function AssistanceButton() {
  return (
    <Link
      to="/app/aide"
      className="pressable pulse-glow fixed bottom-24 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-2xl gradient-brand text-primary-foreground shadow-xl shadow-primary/30 lg:bottom-6"
      aria-label={t("nav.openTheHelpCenter")}
    >
      <Headphones className="h-5 w-5" strokeWidth={2.2} />
    </Link>
  );
}
