import { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { inputCls } from "@/components/app/PageHeader";
import { api } from "@/lib/api/endpoints";
import { BUTTON_LABELS, LIMITS } from "@/lib/constants";
import { t } from "@/i18n";

export type Draft = { copy: string; buttonLabel: string; imageUrl: string | null };
export const emptyDraft = (): Draft => ({ copy: "", buttonLabel: BUTTON_LABELS[0].value, imageUrl: null });
const MAX = 900; // AD_TEXT_MAX_LENGTH côté backend

export function CreativeFields({ value, onChange }: { value: Draft; onChange: (v: Draft) => void }) {
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error(t("x.imageTooBig"));
    setBusy(true);
    try { onChange({ ...value, imageUrl: await api.campaigns.uploadImage(file) }); }
    catch { toast.error(t("x.uploadFailed")); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      {value.imageUrl ? (
        <div className="relative">
          <img src={value.imageUrl} alt="" className="max-h-56 w-full rounded-2xl object-cover" />
          <button type="button" aria-label={t("common.delete")} className="absolute right-2 top-2 rounded-full bg-background p-2" onClick={() => onChange({ ...value, imageUrl: null })}><X className="h-4 w-4" /></button>
        </div>
      ) : (
        <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border text-[13px] text-subtle">
          <ImagePlus className="h-5 w-5" />{busy ? t("x.uploading") : t("x.addImage")}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        </label>
      )}
      <textarea className={`${inputCls} h-28 py-2`} maxLength={MAX} placeholder={t("camp.adText")} value={value.copy} onChange={(e) => onChange({ ...value, copy: e.target.value })} />
      <p className="num text-right text-[11px] text-subtle">{value.copy.length} / {MAX} (min. {LIMITS.minAdTextLength})</p>
      <select className={inputCls} value={value.buttonLabel} onChange={(e) => onChange({ ...value, buttonLabel: e.target.value })}>{BUTTON_LABELS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}</select>
    </div>
  );
}
