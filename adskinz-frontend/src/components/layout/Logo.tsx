export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <img src="/logo.png" alt="AdsKinz" width={size} height={size} style={{ width: size, height: size }} className="shrink-0 object-contain" />
      <span className="font-display text-[18px] font-bold tracking-tight">Ads<span className="text-gradient-brand">Kinz</span></span>
    </span>
  );
}
