/** Kompass-Logo (schlicht, wie im Entwurf): dünner Messingring, Nadel nach Norden (rot) und Süden (hell). */
export function CompassMark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="compass-mark">
      <circle cx="20" cy="20" r="17" fill="none" stroke="var(--brass)" strokeWidth="2" />
      <path d="M20 7 24 20H16z" fill="var(--needle)" />
      <path d="M20 33 16 20h8z" fill="var(--needle-s)" />
    </svg>
  );
}
