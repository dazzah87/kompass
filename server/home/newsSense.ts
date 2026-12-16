// „Kurz gemeldet“: Gehörtes per Sinn-Vergleich einer Meldung zuordnen (shared/sense.ts, Modell über server/home/sense.ts).
import { newsKey, recent, type NewsEntry } from '../../shared/news.ts';
import { bestSense, passageText, queryText, senseFits, type SenseBest } from '../../shared/sense.ts';
import { senseVectors } from './sense.ts';

/** So lange wartet ein Abruf auf die Fingerabdrücke; rechnet das Modell länger (erstes Mal alle Meldungen), geht es im
 *  Hintergrund weiter und der nächste Abruf nimmt das Ergebnis */
const WAIT_MS = 3_000;

export type Sensed = { hit: NewsEntry | null; best: (SenseBest & { title: string }) | null };

/** Beste Meldung zum Gehörten. 'wait' = rechnet noch (nichts zeigen, nicht auf Wörter ausweichen – das brächte die alten
 *  Fehltreffer), null = Sinn-Vergleich gestört ⇒ Wortabgleich. `taken`: Meldungen, die schon bei einem anderen Thema stehen */
export async function bySense(
  heard: string,
  cands: readonly NewsEntry[],
  taken: ReadonlySet<string>,
  now: number,
  vectors = senseVectors,
  wait = WAIT_MS,
): Promise<Sensed | 'wait' | null> {
  const seen = new Set(taken);
  const list = cands.filter((e) => {
    const k = newsKey(e);
    if (!k || seen.has(k) || !recent(e, now)) return false;
    seen.add(k);
    return true;
  });
  if (!list.length) return { hit: null, best: null };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'wait'>((done) => (timer = setTimeout(() => done('wait'), wait)));
  const got = await Promise.race([vectors([queryText(heard), ...list.map(passageText)], now), late]);
  clearTimeout(timer);
  if (got === 'wait') return 'wait';
  if (got.some((v) => !v)) return null;
  const [q, ...p] = got as number[][];
  const best = bestSense(q!, p);
  if (!best) return { hit: null, best: null };
  return { hit: senseFits(best) ? list[best.i]! : null, best: { ...best, title: list[best.i]!.title } };
}
