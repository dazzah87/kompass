// „Alles geschafft“ in „Mein Tag“: Die Bilder der heutigen Aufgaben fliegen von ihren Karten in einen Kompass um das Gesicht des
// Kindes. Die Nadel läuft einmal an allen vorbei und bleibt im Norden stehen, dort leuchtet der Nordstern. Antippen beendet es
// sofort. Zeiten: src/lib/kidCheer.ts, Aussehen und „Bewegung reduzieren“ (nur Überblenden): styles/kidday/cheer.css.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Member, Todo } from '../../../shared/types';
import { CHEER, cheerPics, needleAt } from '../../lib/kidCheer';
import { flightPath } from '../../lib/starFlight';
import { cssVars, Face } from '../ui';

const SPARKS = Array.from({ length: 14 }, (_, i) => ({ angle: (i + 0.5) * (360 / 14), far: 0.68 + (i % 3) * 0.1 }));

const ms = (n: number) => `${n}ms`;

export function KidCheer({ member, todos, onDone }: { member: Member; todos: Todo[]; onDone: () => void }) {
  const [pics] = useState(() => cheerPics(todos)); // bleibt so, auch wenn die Liste währenddessen neu lädt
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = window.setTimeout(onDone, CHEER.end);
    return () => window.clearTimeout(t);
  }, [onDone]);
  // Start jedes Bildes = seine Karte; ohne sichtbares Bild dort (zusammengefasste Routine) wächst es an seinem Platz
  useLayoutEffect(() => {
    const root = ref.current;
    root?.querySelectorAll<HTMLElement>('.cheer-pic').forEach((el) => {
      const from = root.closest('dialog')?.querySelector(`[data-todo="${CSS.escape(el.dataset.pic ?? '')}"] .pic`);
      if (!from) return;
      const { dx, dy } = flightPath(el.getBoundingClientRect(), from.getBoundingClientRect());
      el.style.setProperty('--fx', `${dx}px`);
      el.style.setProperty('--fy', `${dy}px`);
    });
  }, []);
  return (
    <div
      ref={ref}
      className="kid-cheer"
      aria-hidden
      onClick={onDone}
      style={cssVars({
        '--sweep-at': ms(CHEER.sweepAt),
        '--sweep': ms(CHEER.sweep),
        '--north': ms(needleAt(1)),
        '--fade-at': ms(CHEER.fadeAt),
      })}
    >
      <div className="cheer-dial">
        {SPARKS.map((s) => (
          <span key={s.angle} className="cheer-spark" style={cssVars({ '--a': `${s.angle}deg`, '--far': s.far })}>
            <NorthStar />
          </span>
        ))}
        <svg className="cheer-ring" viewBox="0 0 100 100">
          <circle className="plate" cx="50" cy="50" r="49" />
          <circle className="track" cx="50" cy="50" r="48" />
          <circle className="way" cx="50" cy="50" r="48" pathLength="1" />
          <g className="needle">
            <path className="tip" d="M50 22 56 50H44z" />
            <path className="tail" d="M50 78 44 50h12z" />
          </g>
        </svg>
        <span className="cheer-face">
          <Face member={member} />
        </span>
        <span className="cheer-spot north" style={cssVars({ '--a': '0deg' })}>
          <NorthStar />
        </span>
        {pics.map((p, i) => (
          <span key={p.id} className="cheer-spot" style={cssVars({ '--a': `${p.angle}deg` })}>
            <span className="cheer-pic" data-pic={p.id} style={cssVars({ '--i': i, '--at': ms(p.at) })}>
              <i>{p.icon}</i>
            </span>
          </span>
        ))}
      </div>
      <b>Alles geschafft!</b>
    </div>
  );
}

const NorthStar = () => (
  <svg viewBox="0 0 24 24">
    <path d="M12 0 14.8 9.2 24 12l-9.2 2.8L12 24l-2.8-9.2L0 12l9.2-2.8z" />
  </svg>
);
