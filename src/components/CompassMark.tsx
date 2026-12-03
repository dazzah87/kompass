/** Kompass-Logo: Messingring, Nadel nach Norden (rot) und Sueden (hell). */
export function CompassMark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="compass-mark">
      <circle cx="24" cy="24" r="21" fill="none" stroke="var(--brass)" strokeWidth="2.5" />
      <path d="M24 5v4M24 39v4M5 24h4M39 24h4" stroke="var(--brass)" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 9 29 24H19z" fill="var(--needle)" />
      <path d="M24 39 19 24h10z" fill="var(--needle-s)" />
      <circle cx="24" cy="24" r="2.6" fill="var(--brass)" />
    </svg>
  );
}
