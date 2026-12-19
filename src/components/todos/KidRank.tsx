// Stufe bei „Mein Tag“: aktueller Rang, Weg zur nächsten Stufe, Feier bei der Beförderung. Antippen ⇒ Expeditionskarte.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { weekRow } from '../../../shared/kidday';
import { promotion, rankFor, type Rank } from '../../../shared/ranks';
import { api } from '../../api';
import { cssVars } from '../ui';
import { promotedText, rankSay, starsSay } from '../../../shared/kidSay';
import { canSpeak, speak } from '../../addons/tts/speak';
import { RankMap } from './RankMap';

/** seen = hoechste schon gefeierte Stufe (am Server, fuer alle Geraete gleich) */
/** week = Sterne dieser Woche, als kleine Reihe (die große Zahl oben zeigt alle Sterne) */
export function KidRank({
  memberId,
  color,
  total,
  seen,
  week,
}: {
  memberId: string;
  color: string;
  total: number | undefined;
  seen: number;
  week: number;
}) {
  const qc = useQueryClient();
  const prev = useRef<number | undefined>(undefined);
  const [party, setParty] = useState<Rank | null>(null);
  const [map, setMap] = useState(false);
  useEffect(() => {
    // erst ab dem zweiten bekannten Wert: Öffnen allein ist keine Beförderung
    if (total === undefined) return;
    if (prev.current !== undefined) {
      const p = promotion(prev.current, total, seen);
      if (p) {
        setParty(p);
        if (canSpeak()) speak(promotedText(p.name)); // auch ohne Lesen: neue Stufe hören
        // sofort hier merken (kein zweites Mal, falls die Antwort dauert), dann am Server fuer alle Geraete
        qc.setQueryData<Record<string, { seen: number }>>(
          ['stars'],
          (o) => o && { ...o, [memberId]: { ...o[memberId], seen: rankFor(total).index } },
        );
        api.rankSeen(memberId, rankFor(total).index).finally(() => qc.invalidateQueries({ queryKey: ['stars'] }));
      }
    }
    prev.current = total;
  }, [total, memberId, seen, qc]);
  const s = rankFor(total ?? 0);
  return (
    <>
      <button
        type="button"
        className="kid-rank"
        onClick={() => setMap(true)}
        aria-label={`${rankSay(s.rank.name, s.toNext, s.next.name)} Diese Woche: ${starsSay(week)}. Expeditionskarte öffnen.`}
      >
        <span className="pic" aria-hidden>
          {s.rank.icon}
        </span>
        <span className="grow" aria-hidden>
          <b>{s.rank.name}</b>
          <span className="bar" style={cssVars({ '--p': s.progress })}>
            <i />
          </span>
          <small className="kid-next">
            <span className="kid-next-pre">Noch </span>
            {`${s.toNext} ⭐ bis ${s.next.icon} ${s.next.name}`}
          </small>
        </span>
        <WeekRow week={week} />
        <ChevronRight className="kid-rank-more" size={28} aria-hidden />
      </button>
      {map && <RankMap total={total ?? 0} color={color} onClose={() => setMap(false)} />}
      {party && (
        <button
          className="kid-party"
          onClick={() => setParty(null)}
          aria-label={`Neue Stufe! Du bist jetzt ${party.name}. Tippe, um weiterzumachen.`}
        >
          <span className="pic" aria-hidden>
            {party.icon}
          </span>
          <b>Befördert!</b>
          <span>
            Du bist jetzt <strong>{party.name}</strong>
          </span>
          <small>Antippen zum Weitermachen</small>
        </button>
      )}
    </>
  );
}

/** Diese Woche als kleine Sterne (auch ohne Lesen verständlich) */
function WeekRow({ week }: { week: number }) {
  const { stars, more } = weekRow(week);
  return (
    <span className="kid-week" aria-hidden>
      <small aria-hidden>Diese Woche</small>
      <span aria-hidden>
        {stars ? '⭐'.repeat(stars) : <i className="kid-week-none">⭐</i>}
        {more > 0 && <b> +{more}</b>}
      </span>
    </span>
  );
}
