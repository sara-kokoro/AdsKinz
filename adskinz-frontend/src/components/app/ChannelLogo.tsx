import { useEffect, useState } from "react";

// Affiche la photo de la chaîne si elle existe, sinon (ou si l'image ne charge pas) la première lettre du nom.
export function ChannelLogo({ src, name, className = "h-13 w-13", textClass = "text-[20px]" }: { src?: string | null; name: string; className?: string; textClass?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (src && !failed) {
    return <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className={`${className} shrink-0 rounded-2xl object-cover`} />;
  }
  return <span className={`${className} flex shrink-0 items-center justify-center rounded-2xl gradient-brand font-display ${textClass} font-bold text-primary-foreground`}>{(name || "?").charAt(0).toUpperCase()}</span>;
}
