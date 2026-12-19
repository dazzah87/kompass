// Expeditionskarte in „Mein Tag“: alle Stufen von links nach rechts auf einem geschwungenen Weg (Land → Meer → Himmel).
// Beim Öffnen steht die aktuelle Station ganz links; erreichte in Farbe mit Haken, kommende mit ihrem festen Wert „ab N ⭐“.
// Antippen einer Station liest sie vor (für Kinder, die noch nicht lesen).
import { useLayoutEffect, useRef } from 'react';
import { rankFor, rankPath, type Station } from '../../../shared/ranks';
import { starsSay } from '../../../shared/kidSay';
import { canSpeak, speak } from '../../addons/tts/speak';
import { COL, HEIGHT, segmentPath, waveAt, wavePath } from '../../lib/rankWave';
import { cssVars, Modal } from '../ui';

const say = (s: Station) =>
  s.state === 'done'
    ? `${s.rank.name}. Geschafft!`
    : s.state === 'here'
      ? `${s.rank.name}. Hier bist du gerade.`
      : `${s.rank.name}. Dafür brauchst du ${starsSay(s.rank.from, true)}.`;

export function RankMap({ total, color, onClose }: { total: number; color: string; onClose: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const path = rankPath(total);
  const here = Math.max(
    0,
    path.findIndex((s) => s.state === 'here'),
  );
  // Stück des Wegs bis zur nächsten Stufe, so weit wie schon gesammelt (Anteil 0–1)
  const part = Math.min(1, Math.max(0, rankFor(total).progress));
  // aktuelle Station ganz links (von Hand statt scrollIntoView-Optionen: sicher auch in Safari 16); am Anfang ist das der Entdecker
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = waveAt(here).x - COL / 2;
  }, [here]);
  return (
    <Modal title="Meine Expedition" onClose={onClose} color={color} wide>
      <div className="rank-box">
        <div className="rank-map" ref={scroller} style={cssVars({ '--c': color })}>
          <span className="rank-pad" aria-hidden />
          <div className="rank-track" style={{ width: path.length * COL, height: HEIGHT }}>
            <svg className="rank-way" width={path.length * COL} height={HEIGHT} aria-hidden>
              <path d={wavePath(path.length)} className="todo" />
              <path d={wavePath(here + 1)} className="walked" />
              {part > 0 && <path d={segmentPath(here)} className="walked" pathLength={1} strokeDasharray={`${part} 1`} />}
            </svg>
            <ol>
              {path.map((s, i) => {
                const at = waveAt(i);
                return (
                  <li key={s.rank.name} className={s.state} style={{ left: at.x - COL / 2, top: at.y - 28 }}>
                    <button
                      type="button"
                      className="press"
                      aria-label={say(s)}
                      onClick={() => {
                        if (canSpeak()) speak(say(s));
                      }}
                    >
                      <span className="pic" aria-hidden>
                        {s.rank.icon}
                      </span>
                      <b aria-hidden>{s.rank.name}</b>
                      <small aria-hidden>
                        {s.state === 'done' ? '✓ geschafft' : s.state === 'here' ? 'Du bist hier' : `ab ${s.rank.from} ⭐`}
                      </small>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          <span className="rank-pad" aria-hidden />
        </div>
      </div>
    </Modal>
  );
}
