import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-primary"><span className="h-px w-6 bg-primary" />{children}</p>;
}

export function SectionHeading({ eyebrow, title, subtitle, center = false }: { eyebrow: string; title: string; subtitle?: string; center?: boolean }) {
  return <div className={center ? "mx-auto max-w-3xl text-center" : "max-w-2xl"}><div className={center ? "flex justify-center" : ""}><Eyebrow>{eyebrow}</Eyebrow></div><h2 className="mt-4 font-display text-[34px] font-bold leading-[1.08] tracking-[-0.04em] sm:text-[44px] lg:text-[50px]">{title}</h2>{subtitle && <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground sm:text-[17px]">{subtitle}</p>}</div>;
}

export function Cta({ to, role, children, secondary = false }: { to: string; role?: "advertiser" | "publisher"; children: ReactNode; secondary?: boolean }) {
  return <Link to={to} search={role ? { role } : undefined} className={`pressable inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-[14px] font-bold ${secondary ? "border border-border bg-surface text-foreground" : "gradient-brand text-primary-foreground shadow-xl shadow-primary/20"}`}>{children}<ArrowRight className="h-4 w-4" /></Link>;
}

export function FeaturePoints({ items }: { items: { title: string; desc: string }[] }) {
  return <div className="space-y-5">{items.map((item, i) => <div key={item.title} className="flex gap-4"><span className="num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-[12px] font-bold text-primary">0{i + 1}</span><div><h3 className="text-[16px] font-bold">{item.title}</h3><p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{item.desc}</p></div></div>)}</div>;
}

export function SectionShell({ id, children, className = "" }: { id?: string; children: ReactNode; className?: string }) {
  return <section id={id} className={`scroll-mt-24 px-5 py-16 sm:py-20 lg:px-8 lg:py-24 ${className}`}><div className="mx-auto max-w-7xl">{children}</div></section>;
}
