// Lautstärke: Regler folgt dem Finger sofort, übernimmt den Wert nach kurzer Ruhe. iPad/iPhone: nur Tasten am Gerät.
import { useEffect, useRef, useState } from 'react';
import { Volume1, Volume2 } from 'lucide-react';
import type { Player } from './usePlayer';

export function VolumeRow({ p }: { p: Player }) {
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (p.volume === null) return <p className="home-vol-hint muted">Lautstärke mit den Tasten am Gerät</p>;
  const v = draft ?? p.volume;
  const set = (n: number) => {
    const val = Math.max(0, Math.min(100, n));
    setDraft(val);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      p.setVolume(val);
      setDraft(null);
    }, 350);
  };
  return (
    <div className="home-vol">
      <button type="button" className="home-vol-btn" onClick={() => set(v - 5)} aria-label="Leiser">
        <Volume1 size={20} />
      </button>
      <input
        type="range"
        min={0}
        max={100}
        value={v}
        onChange={(e) => set(Number(e.target.value))}
        aria-label="Lautstärke"
        aria-valuetext={`${v} Prozent`}
        style={{ '--fill': `${v}%` } as React.CSSProperties}
      />
      <button type="button" className="home-vol-btn" onClick={() => set(v + 5)} aria-label="Lauter">
        <Volume2 size={20} />
      </button>
    </div>
  );
}
