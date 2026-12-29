// Stufe bei „Mein Tag“: aktueller Rang, Weg zur nächsten Stufe, Feier bei der Beförderung. Antippen ⇒ Expeditionskarte.
import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { weekRow } from '../../../shared/kidday';
import { promotion, rankFor, type Rank } from '../../../shared/ranks';
import { useRankSeen } from '../../hooks';
import { cssVars } from '../ui';
import { promotedText, rankSay, starsSay } from '../../../shared/kidSay';
import { canSpeak, speak } from '../../addons/tts/speak';
import { RankMap } from './RankMap';

/** seen = hoechste schon gefeierte Stufe (am Server, fuer alle Geraete gleich) */
/** hold = der Kompass „Alles geschafft“ läuft: neue Stufe erst danach zeigen und ansagen */
/** week = Sterne dieser Woche, als kleine Reihe (die große Zahl oben zeigt alle Sterne) */
export function KidRank({
  memberId,
  color,
  total,
  seen,
  week,
  hold = false,
}: {
  memberId: string;
  color: string;
  total: number | undefined;
  seen: number;
  week: number;
  hold?: boolean;
}) {
  const { mutate: markSeen } = useRankSeen();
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
        // sofort hier merken (kein zweites Mal, falls die Antwort dauert), dann am Server fuer alle Geraete
        markSeen({ memberId, index: rankFor(total).index });
      }
    }
    prev.current = total;
  }, [total, memberId, seen, markSeen]);
  const shown = hold ? null : party;
  useEffect(() => {
    if (shown && canSpeak()) speak(promotedText(shown.name)); // auch ohne Lesen: neue Stufe hören
  }, [shown]);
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
      {shown && (
        <button
          className="kid-party"
          onClick={() => setParty(null)}
          aria-label={`Neue Stufe! Du bist jetzt ${shown.name}. Tippe, um weiterzumachen.`}
        >
          <span className="pic" aria-hidden>
            {shown.icon}
          </span>
          <b>Befördert!</b>
          <span>
            Du bist jetzt <strong>{shown.name}</strong>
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
