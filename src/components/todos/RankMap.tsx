// Expeditionskarte in „Mein Tag“: alle Stufen als geschwungener Weg – erreicht (farbig, Haken), „Du bist hier“, kommende mit „noch N ⭐“.
// Antippen einer Station liest sie vor (für Kinder, die noch nicht lesen).
import { useEffect, useRef } from 'react';
import { rankPath, type Station } from '../../../shared/ranks';
import { starsSay } from '../../../shared/kidSay';
import { canSpeak, speak } from '../../lib/speak';
import { cssVars, Modal } from '../ui';
import { ROW, waveX, wavePath } from '../../lib/rankWave';

const say = (s: Station) =>
  s.state === 'done' ? `${s.rank.name}. Geschafft!` : s.state === 'here' ? `${s.rank.name}. Hier bist du gerade.` : `${s.rank.name}. Noch ${starsSay(s.toGo)}.`;

export function RankMap({ total, color, onClose }: { total: number; color: string; onClose: () => void }) {
  const here = useRef<HTMLButtonElement>(null);
  useEffect(() => { here.current?.scrollIntoView?.({ block: 'center' }); }, []);
  const path = rankPath(total);
  const reached = path.findIndex((s) => s.state === 'here') + 1; // bis „hier“ in Farbe
  return (
    <Modal title="Meine Expedition" onClose={onClose} color={color}>
      <div className="rank-map" style={cssVars({ '--c': color })}>
        <svg className="rank-way" width="100%" height={path.length * ROW} aria-hidden>
          <path d={wavePath(path.length)} className="todo" />
          <path d={wavePath(reached)} className="walked" />
        </svg>
        <ol>
          {path.map((s, i) => (
            <li key={s.rank.name} className={s.state} style={cssVars({ '--x': `${waveX(i)}px` })}>
              <button type="button" ref={s.state === 'here' ? here : undefined} className="press" aria-label={say(s)}
                onClick={() => { if (canSpeak()) speak(say(s)); }}>
                <span className="pic" aria-hidden>{s.rank.icon}</span>
                <span className="grow" aria-hidden>
                  <b>{s.rank.name}</b>
                  <small>{s.state === 'done' ? '✓ geschafft' : s.state === 'here' ? 'Du bist hier' : `noch ${s.toGo} ⭐`}</small>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </Modal>
  );
}
