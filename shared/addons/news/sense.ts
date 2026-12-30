// „Kurz gemeldet“: Sinn-Vergleich – rein, für Tests. Das Sprachmodell (scripts/sense.py) macht aus dem Gehörten und aus
// jeder Meldung einen „Sinn-Fingerabdruck“ (Vektor der Länge 1); ähnlicher Sinn ⇒ großes Skalarprodukt, auch wenn kaum
// ein Wort gleich ist („Freihandelszone · Indien“ ↔ „EU und Indien einigen sich auf Handelspakt“).
import type { NewsEntry } from './news.ts';

/** So ähnlich muss die beste Meldung mindestens sein … */
const SENSE_MIN = 0.84;
/** … und so weit vor der nächstbesten zu einem anderen Thema liegen (bei Reportagen ohne Meldung liegen alle dicht beisammen).
 *  Eingestellt an der Mitschrift vom 17.12. früh (212 Vergleiche): richtige Meldungen ab Sinn 0,841 mit Vorsprung ≥ 0,02;
 *  Beiträge ohne Meldung, Werbung und Verkehr nie über 0,019 Vorsprung, wenn der Sinn ≥ 0,84 war (Fälle in sense.test.ts) */
const SENSE_LEAD = 0.02;
/** Meldungen, die einander so ähnlich sind, gelten als dasselbe Thema (zwei Meldungen zur SPD-Spitze sind keine Konkurrenz) */
const SAME_TOPIC = 0.9;
/** Meldungen, die einander so ähnlich sind, erzählen dieselbe Geschichte: steht eine davon schon da, kommt keine zweite
 *  (Mitschrift 17./18.12.: dreimal Scheuer-Urteil 0,97, dreimal Brandenburger Haushalt ≥ 0,92; verschiedene Geschichten
 *  höchstens 0,908 – Alba-Frauen und Handballerin Emily Vogel) */
export const SAME_STORY = 0.91;
/** Wetterbericht: kommt jede halbe Stunde im Radio, als Karte nutzlos („Wetterlage und Temperaturen“) */
export const isWeather = (title: string) => /^wetter|wetterlage|temperaturen/i.test(title);
/** Gehört wurde gerade der Wetterbericht: mindestens zwei Wetterangaben („6 Grad“, „11°“, „Temperaturen“, „Höchstwerte“) in
 *  den letzten ~20 s (300 Zeichen). Dann ist jede Meldung ein Fehlgriff (Mitschrift 21. und 30.12.: „Verkaufsoffener Sonntag“
 *  und „Sportmärchen“ zum Wetter); ältere Wetterreste am Anfang eines Beitrags stören nicht */
const WEATHER_WORDS = /\d+\s*(?:grad\b|°)|temperatur|höchstwert|höchsttemperatur|tiefstwert/gi;
export const heardWeather = (heard: string) => (heard.slice(-300).match(WEATHER_WORDS) ?? []).length >= 2;

/** Texte fürs Modell (multilingual-e5 erwartet diese Vorsilben) */
export const queryText = (heard: string) => `query: ${heard}`;
export const passageText = (e: NewsEntry) => `passage: ${e.title}${e.text ? `. ${e.text}` : ''}`;

export const dot = (a: readonly number[], b: readonly number[]) => {
  let s = 0;
  for (let i = 0; i < a.length && i < b.length; i++) s += a[i]! * b[i]!;
  return s;
};

export type SenseBest = { i: number; score: number; lead: number };

/** Beste Meldung zum Gehörten: Index, Ähnlichkeit und Vorsprung vor der besten Meldung zu einem anderen Thema */
export function bestSense(query: readonly number[], passages: readonly (readonly number[])[]): SenseBest | null {
  if (!passages.length) return null;
  const scores = passages.map((p) => dot(query, p));
  const order = scores.map((_, i) => i).sort((a, b) => scores[b]! - scores[a]!);
  const top = order[0]!;
  const rival = order.slice(1).find((j) => dot(passages[top]!, passages[j]!) < SAME_TOPIC);
  return { i: top, score: scores[top]!, lead: rival === undefined ? 1 : scores[top]! - scores[rival]! };
}

/** Reicht das für einen Treffer? */
export const senseFits = (b: SenseBest | null): b is SenseBest => !!b && b.score >= SENSE_MIN && b.lead >= SENSE_LEAD;

/** Fürs Server-Protokoll: „0.87, Vorsprung 0.07“ */
export const senseNote = (b: SenseBest) => `Sinn ${b.score.toFixed(2)}, Vorsprung ${b.lead.toFixed(2)}`;
