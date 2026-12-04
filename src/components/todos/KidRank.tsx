// Stufe bei „Mein Tag“: aktueller Rang, Weg zur nächsten Stufe, Feier bei der Beförderung.
import { useEffect, useRef, useState } from 'react';
import { promotion, rankFor, type Rank } from '../../../shared/ranks';
import { cssVars } from '../ui';

/** Hoechste schon gefeierte Stufe je Kind (dieses Geraet) */
const seenKey = (id: string) => `pk.rankSeen.${id}`;
const readSeen = (id: string) => { try { return Number(localStorage.getItem(seenKey(id)) ?? -1); } catch { return -1; } };

export function KidRank({ memberId, total }: { memberId: string; total: number | undefined }) {
  const prev = useRef<number | undefined>(undefined);
  const [party, setParty] = useState<Rank | null>(null);
  useEffect(() => {
    // erst ab dem zweiten bekannten Wert: Öffnen allein ist keine Beförderung
    if (total === undefined) return;
    if (prev.current !== undefined) {
      const p = promotion(prev.current, total, readSeen(memberId));
      if (p) {
        setParty(p);
        try { localStorage.setItem(seenKey(memberId), String(rankFor(total).index)); } catch { /* privater Modus */ }
      }
    }
    prev.current = total;
  }, [total, memberId]);
  const s = rankFor(total ?? 0);
  return (
    <>
      <div className="kid-rank" aria-label={`Stufe: ${s.rank.name}`}>
        <span className="pic" aria-hidden>{s.rank.icon}</span>
        <div className="grow">
          <b>{s.rank.name}</b>
          <div className="bar" style={cssVars({ '--p': s.progress })} aria-hidden><i /></div>
          <small>{s.next ? `Noch ${s.toNext} ⭐ bis ${s.next.icon} ${s.next.name}` : 'Höchste Stufe erreicht – toll!'}</small>
        </div>
        <span className="total" aria-label={`${total ?? 0} Sterne insgesamt`}>⭐ {total ?? 0}</span>
      </div>
      {party && (
        <button className="kid-party" onClick={() => setParty(null)} aria-label={`Befördert: ${party.name}. Antippen zum Schließen`}>
          <span className="pic" aria-hidden>{party.icon}</span>
          <b>Befördert!</b>
          <span>Du bist jetzt <strong>{party.name}</strong></span>
          <small>Antippen zum Weitermachen</small>
        </button>
      )}
    </>
  );
}
