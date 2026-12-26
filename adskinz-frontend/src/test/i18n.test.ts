import { describe, expect, it } from "vitest";
import fr from "@/i18n/fr.json";
import en from "@/i18n/en.json";

function keys(o: object, p = ""): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === "object" ? keys(v as object, `${p}${k}.`) : [`${p}${k}`],
  );
}

describe("i18n", () => {
  it("en has exactly the same keys as fr", () => {
    expect(keys(en).sort()).toEqual(keys(fr).sort());
  });
});
