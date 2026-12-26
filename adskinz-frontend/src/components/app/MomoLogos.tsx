// Aperçu des réseaux Mobile Money : MTN, Moov, Mixx By Yas, et « … » pour les autres.
export function MomoLogos({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <span className="flex items-center justify-center gap-1">
      {["mtn", "moov", "mixx"].map((o) => (
        <img key={o} src={`/afriq/${o}.png`} alt="" className={`${className} rounded-md object-contain`} />
      ))}
      <span aria-hidden className="text-subtle">…</span>
    </span>
  );
}
