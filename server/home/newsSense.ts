// „Kurz gemeldet“: Gehörtes per Sinn-Vergleich einer Meldung zuordnen (shared/sense.ts, Modell über server/home/sense.ts).
import { newsKey, recent, type NewsEntry } from '../../shared/news.ts';
import { bestSense, dot, passageText, queryText, senseFits, type SenseBest } from '../../shared/sense.ts';
import type { Heard } from './listen.ts';
import { senseVectors } from './sense.ts';

/** So lange wartet ein Abruf auf die Fingerabdrücke; rechnet das Modell länger (erstes Mal alle Meldungen), geht es im
 *  Hintergrund weiter und der nächste Abruf nimmt das Ergebnis */
const WAIT_MS = 3_000;

/** `top`: die drei ähnlichsten Meldungen (für die Mitschrift zum Nachschärfen) */
export type Sensed = { hit: NewsEntry | null; best: (SenseBest & { title: string }) | null; top: { title: string; score: number }[] };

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
  if (!list.length) return { hit: null, best: null, top: [] };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'wait'>((done) => (timer = setTimeout(() => done('wait'), wait)));
  const got = await Promise.race([vectors([queryText(heard), ...list.map(passageText)], now), late]);
  clearTimeout(timer);
  if (got === 'wait') return 'wait';
  if (got.some((v) => !v)) return null;
  const [q, ...p] = got as number[][];
  const best = bestSense(q!, p)!;
  const top = p
    .map((v, i) => ({ title: list[i]!.title, score: Math.round(dot(q!, v) * 1000) / 1000 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return { hit: senseFits(best) ? list[best.i]! : null, best: { ...best, title: list[best.i]!.title }, top };
}

/** Beitrag bis jetzt: alle Stücke ab ~20 s vor Beginn des Themas, höchstens die letzten 60 s (mehr verwässert und passt
 *  nicht mehr ins Modell). Mit jedem Stück wird die Zuordnung sicherer; ein neues Thema beginnt ohne Reste vom alten */
const BEFORE_MS = 20_000;
const BLOCK_MS = 60_000;
export function topicText(heard: readonly Heard[], start: number, now: number): string {
  const from = Math.max(start - BEFORE_MS, now - BLOCK_MS);
  return heard
    .filter((h) => Date.parse(h.at) >= from)
    .map((h) => h.text)
    .filter(Boolean)
    .join(' ');
}

export type SenseTry = { kind: 'jetzt' | 'beitrag'; text: string; sn: Sensed | 'wait' | null };

/** Zuletzt Gehörtes (schnell nach einem Wechsel) und ganzer Beitrag (sicherer, wenn mehr gesagt wurde) vergleichen: ein
 *  Treffer aus einem von beiden zählt; sonst 'wait', wenn einer noch rechnet; sonst das Ergebnis fürs zuletzt Gehörte */
export async function senseEither(
  texts: { jetzt: string; beitrag: string },
  cands: readonly NewsEntry[],
  taken: ReadonlySet<string>,
  now: number,
  vectors = senseVectors,
  wait = WAIT_MS,
): Promise<{ pick: Sensed | 'wait' | null; tries: SenseTry[] }> {
  const asks: Omit<SenseTry, 'sn'>[] = [{ kind: 'jetzt', text: texts.jetzt }];
  if (texts.beitrag && texts.beitrag !== texts.jetzt) asks.push({ kind: 'beitrag', text: texts.beitrag });
  const tries = await Promise.all(asks.map(async (a) => ({ ...a, sn: await bySense(a.text, cands, taken, now, vectors, wait) })));
  const hit = tries.find((t) => t.sn && t.sn !== 'wait' && t.sn.hit);
  const pick = hit ? hit.sn : tries.some((t) => t.sn === 'wait') ? 'wait' : tries[0]!.sn;
  return { pick, tries };
}
