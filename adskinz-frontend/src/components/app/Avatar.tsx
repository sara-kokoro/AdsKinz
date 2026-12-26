import { useEffect, useState } from "react";

// Photo de profil (ex. celle de Telegram) ; si elle manque ou ne charge pas, la première lettre du nom.
export function Avatar({ src, name, className = "h-16 w-16 rounded-3xl", textClass = "text-[25px]" }: { src?: string | null; name: string; className?: string; textClass?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (src && !failed) {
    return <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`${className} shrink-0 object-cover`} />;
  }
  return <span className={`${className} flex shrink-0 items-center justify-center bg-primary-foreground/15 font-display ${textClass} font-bold`}>{(name || "?").charAt(0).toUpperCase()}</span>;
}
