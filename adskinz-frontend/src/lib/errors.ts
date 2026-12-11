import { ApiError } from "./api/client";
import { t } from "@/i18n";

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const key = `errors.${err.code}`;
    const tr = t(key);
    return tr !== key ? tr : err.message || t("errors.unknown_error");
  }
  return t("errors.unknown_error");
}
