import { t } from "@/i18n";
import { POSTING_BOT } from "@/lib/constants";

// Le backend écrit les motifs en anglais ; on les reconnaît pour les afficher dans la langue de l'interface.
export function reasonText(reason: string | null | undefined): string {
  if (!reason) return "";
  let m = reason.match(/The Telegram account (@\w+) is not an administrator/);
  if (m) return t("cd.reasonAdmin", { handle: m[1] ?? "" });
  m = reason.match(/The channel has (\d+) subscribers; the minimum is (\d+)/);
  if (m) return t("cd.reasonMinSubs", { n: m[1] ?? "", min: m[2] ?? "" });
  if (/failed \d+ consecutive admin checks/.test(reason)) return t("cd.reasonBotChecks", { bot: POSTING_BOT });
  if (/removed or demoted/.test(reason)) return t("cd.reasonBotRemoved", { bot: POSTING_BOT });
  return reason;
}
