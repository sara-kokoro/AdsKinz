import { useState } from "react";
import { inputCls } from "@/components/app/PageHeader";
import { COUNTRIES, flag, type Country } from "@/lib/payouts";

export function CountrySelect({ value, onChange, lang, countries = COUNTRIES }: { countries?: Country[]; value: Country | null; onChange: (c: Country) => void; lang: "fr" | "en" }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const list = countries.filter((c) => c[lang].toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`${inputCls} flex items-center justify-between gap-2 text-left`}>
        <span className="truncate">{value ? `${flag(value.code)}  ${value[lang]}` : lang === "en" ? "Choose your country" : "Choisissez votre pays"}</span>
        <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="mt-2 overflow-hidden rounded-xl border border-border bg-background">
          <input className={`${inputCls} rounded-none border-0 border-b`} placeholder={lang === "en" ? "Search…" : "Rechercher…"} value={search} onChange={(e) => setSearch(e.target.value)} />
          <ul className="max-h-64 overflow-y-auto">
            {list.map((c) => (
              <li key={c.code}>
                <button type="button" onClick={() => { onChange(c); setOpen(false); setSearch(""); }} className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-[14px] ${value?.code === c.code ? "bg-muted font-bold" : ""}`}>
                  <span className="text-[20px]">{flag(c.code)}</span>
                  <span className="flex-1 truncate">{c[lang]}</span>
                  <span className="text-[12px] text-subtle">+{c.dial}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
