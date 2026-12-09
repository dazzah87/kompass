// Expeditionskarte in „Mein Tag“: alle Stufen als Weg – erreicht (farbig, Haken), „Du bist hier“, kommende mit „noch N ⭐“.
// Antippen einer Station liest sie vor (für Kinder, die noch nicht lesen).
import { useEffect, useRef } from 'react';
import { rankPath, type Station } from '../../../shared/ranks';
import { starsSay } from '../../../shared/kidSay';
import { canSpeak, speak } from '../../lib/speak';
import { cssVars, Modal } from '../ui';

const say = (s: Station) =>
  s.state === 'done' ? `${s.rank.name}. Geschafft!` : s.state === 'here' ? `${s.rank.name}. Hier bist du gerade.` : `${s.rank.name}. Noch ${starsSay(s.toGo)}.`;

export function RankMap({ total, color, onClose }: { total: number; color: string; onClose: () => void }) {
  const here = useRef<HTMLButtonElement>(null);
  useEffect(() => { here.current?.scrollIntoView?.({ block: 'center' }); }, []);
  return (
    <Modal title="Meine Expedition" onClose={onClose} color={color}>
      <ol className="rank-map" style={cssVars({ '--c': color })}>
        {rankPath(total).map((s) => (
          <li key={s.rank.name} className={s.state}>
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
    </Modal>
  );
}
