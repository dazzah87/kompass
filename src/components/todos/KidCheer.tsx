// „Alles geschafft“ in „Mein Tag“: kurzer Sternenregen über dem Bildschirm (Tippen geht durch). Bei „Bewegung reduzieren“ nur das 🎉.
import { useEffect } from 'react';

const STARS = Array.from({ length: 16 }, (_, i) => ({ left: (i * 37 + 7) % 100, delay: (i % 6) * 0.12, size: 28 + (i % 3) * 12 }));

export function KidCheer({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 2600);
    return () => window.clearTimeout(t);
  }, [onDone]);
  return (
    <div className="kid-cheer" aria-hidden>
      {STARS.map((s, i) => (
        <span key={i} style={{ left: `${s.left}%`, animationDelay: `${s.delay}s`, fontSize: `${s.size}px` }}>
          ⭐
        </span>
      ))}
      <b>🎉</b>
    </div>
  );
}
