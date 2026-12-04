// Stufe bei „Mein Tag“: aktueller Rang, Weg zur nächsten Stufe, Feier bei der Beförderung.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { promotion, rankFor, type Rank } from '../../../shared/ranks';
import { api } from '../../api';
import { cssVars } from '../ui';

/** seen = hoechste schon gefeierte Stufe (am Server, fuer alle Geraete gleich) */
export function KidRank({ memberId, total, seen }: { memberId: string; total: number | undefined; seen: number }) {
  const qc = useQueryClient();
  const prev = useRef<number | undefined>(undefined);
  const [party, setParty] = useState<Rank | null>(null);
  useEffect(() => {
    // erst ab dem zweiten bekannten Wert: Öffnen allein ist keine Beförderung
    if (total === undefined) return;
    if (prev.current !== undefined) {
      const p = promotion(prev.current, total, seen);
      if (p) {
        setParty(p);
        // sofort hier merken (kein zweites Mal, falls die Antwort dauert), dann am Server fuer alle Geraete
        qc.setQueryData<Record<string, { seen: number }>>(['stars'], (o) => o && { ...o, [memberId]: { ...o[memberId], seen: rankFor(total).index } });
        api.rankSeen(memberId, rankFor(total).index).finally(() => qc.invalidateQueries({ queryKey: ['stars'] }));
      }
    }
    prev.current = total;
  }, [total, memberId, seen, qc]);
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
