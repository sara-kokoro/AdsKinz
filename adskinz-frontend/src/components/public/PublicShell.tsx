import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/layout/Logo";
import { t, useT } from "@/i18n";

const NAV_ITEMS = [
  { href: "/guide", key: "guide.nav" },
  { href: "/#fonctionnement", key: "landing.navHow" },
  { href: "/#annonceurs", key: "landing.navAdvertisers" },
  { href: "/#editeurs", key: "landing.navPublishers" },
  { href: "/#formats", key: "landing.navFormats" },
  { href: "/#faq", key: "landing.navFaq" },
] as const;

export function PublicShell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const [open, setOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0);
      setScrolled(window.scrollY > 16);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div className="min-h-screen overflow-clip bg-background text-foreground">
      <header className={`sticky top-0 z-50 border-b transition-all duration-300 ${scrolled || open ? "border-border bg-background/90 shadow-xl shadow-background/30 backdrop-blur-2xl" : "border-transparent bg-background/60 backdrop-blur-xl"}`}>
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-5 lg:px-8">
          <a href="/#" aria-label={t("ui.adskinzHome")} className="pressable shrink-0"><Logo size={34} /></a>
          <nav aria-label={t("ui.mainNavigation")} className="hidden items-center gap-1 rounded-2xl border border-border/70 bg-surface/60 p-1.5 lg:flex">
            {NAV_ITEMS.map((item) => (
              <a key={item.href} href={item.href} className="pressable rounded-xl px-3.5 py-2 text-[12px] font-semibold text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground">
                {t(item.key)}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button onClick={() => setLang(lang === "fr" ? "en" : "fr")} aria-label={lang === "fr" ? "Switch to English" : t("ui.switchToFrench")} className="pressable hidden h-10 rounded-xl border border-border bg-surface px-3 text-[11px] font-bold uppercase text-muted-foreground sm:block">
              {lang === "fr" ? "EN" : "FR"}
            </button>
            <Link to="/login" className="pressable hidden h-10 items-center rounded-xl px-3 text-[12px] font-semibold text-muted-foreground hover:text-foreground md:inline-flex">{t("landing.login")}</Link>
            <Link to="/login" search={{ role: "publisher" }} className="pressable hidden h-10 items-center rounded-xl border border-border px-3 text-[12px] font-semibold text-muted-foreground transition-colors hover:border-magenta/40 hover:text-foreground lg:inline-flex">
              {t("landing.navPublishers")}
            </Link>
            <Link to="/login" search={{ role: "advertiser" }} className="pressable hidden h-10 items-center gap-1.5 rounded-xl gradient-brand px-4 text-[12px] font-bold text-primary-foreground shadow-lg shadow-primary/20 sm:inline-flex">
              {t("landing.navSignup")}<ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? t("common.close") : t("landing.navMenu")} className="pressable flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface lg:hidden">
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-px bg-border/40"><div className="h-full gradient-brand transition-[width] duration-150" style={{ width: `${progress}%` }} /></div>
        {open && (
          <div className="border-t border-border bg-background/95 px-5 pb-5 pt-3 backdrop-blur-2xl lg:hidden">
            <nav className="mx-auto grid max-w-7xl gap-1" aria-label={t("ui.mobileNavigation")}>
              {NAV_ITEMS.map((item, index) => (
                <a key={item.href} href={item.href} onClick={() => setOpen(false)} className="flex items-center justify-between rounded-2xl px-3 py-3 text-[15px] font-semibold text-muted-foreground hover:bg-surface hover:text-foreground">
                  <span>{t(item.key)}</span><span className="num text-[10px] text-subtle">0{index + 1}</span>
                </a>
              ))}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => setLang(lang === "fr" ? "en" : "fr")} className="min-h-11 rounded-xl border border-border bg-surface text-[12px] font-bold">{lang === "fr" ? "English" : "Français"}</button>
                <Link to="/login" search={{ role: "publisher" }} onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-[12px] font-bold">{t("landing.navPublishers")}</Link>
                <Link to="/login" search={{ role: "advertiser" }} onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-xl gradient-brand px-4 text-[12px] font-bold text-primary-foreground">{t("landing.navSignup")}</Link>
              </div>
            </nav>
          </div>
        )}
      </header>
      <main>{children}</main>
      <footer className="relative mt-24 border-t border-border bg-surface/30">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 md:grid-cols-[1.2fr_0.8fr_0.8fr] lg:px-8">
          <div><Logo size={36} /><p className="mt-4 max-w-sm text-[14px] leading-relaxed text-subtle">{t("landing.footerTagline")}</p></div>
          <div><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-foreground">AdsKinz</p><nav className="mt-4 grid gap-3 text-[13px] text-subtle"><a href="/#annonceurs" className="hover:text-foreground">{t("landing.navAdvertisers")}</a><a href="/#editeurs" className="hover:text-foreground">{t("landing.navPublishers")}</a><Link to="/docs/sdk" className="hover:text-foreground">{t("landing.sdk")}</Link></nav></div>
          <div><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-foreground">{t("landing.footerLegal")}</p><nav className="mt-4 grid gap-3 text-[13px] text-subtle"><Link to="/legal/terms" className="hover:text-foreground">{t("landing.terms")}</Link><Link to="/legal/privacy" className="hover:text-foreground">{t("landing.privacy")}</Link><Link to="/login" className="hover:text-foreground">{t("landing.login")}</Link></nav></div>
        </div>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-6 text-[12px] text-subtle lg:px-8"><span>{t("landing.footer")}</span><span>Telegram · FR / EN</span></div>
      </footer>
    </div>
  );
}

export function seo(title: string, description: string) {
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/og-image.jpg" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "/og-image.jpg" },
    ],
  };
}
