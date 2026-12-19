// „Kurz gemeldet“ mit Mithören: Der Kompass-Rechner hört Inforadio mit und schreibt das Gehörte als Text mit
// (scripts/listen.py, server/addons/news/listen.ts). Hier – rein, für Tests – wird aus dem Text das Thema: die auffälligsten
// Hauptwörter (im Deutschen groß geschrieben), z. B. „Landwirte · Sternfahrt · Traktoren“. Damit sucht Kompass dann wie
// bei den Themen aus dem Stream die passende Meldung (shared/addons/news/news.ts).
import { MAX_TOPICS, score, STOP, stems, type TopicEntry } from './news.ts';

/** Häufige Hauptwörter ohne eigenes Thema */
const PLAIN = new Set(
  (
    'jahr jahre jahren jahres monat monate monaten woche wochen tag tage tagen stunde stunden minute minuten uhr zeit ' +
    'prozent euro millionen milliarden menschen leute frau frauen herr mann ende anfang teil fall seite seiten frage ' +
    'fragen antwort grund beispiel moment morgen abend nacht mittag dank vielen hörer hörerinnen hallo guten ' +
    'angaben bericht berichten nachricht nachrichten musik werbung wetter verkehr wochenende sendung programm ' +
    // Wörter, die am Satzanfang groß stehen, ohne Hauptwort zu sein
    'unterdessen außerdem zudem demnach allerdings insgesamt rund etwa knapp fast hier seit laut bislang trotz zunächst ' +
    'schließlich gleichzeitig inzwischen derweil dagegen deshalb daher also zwar dort dazu genau gerade natürlich vielleicht ' +
    // allgemeine Hauptwörter, die zu fast jeder Meldung passen
    'mittlerweile möglichkeit möglichkeiten problem probleme thema themen sache sachen dinge ding dingen art weise welt land leben haus kultur ' +
    // aus dem Server-Protokoll: führten zu fremden Meldungen
    'deutschland länder ländern gesetz gesetze arbeit tages situation situationen vorstellung vorstellungen ausmaß ansicht ' +
    'entscheidung herausforderung herausforderungen fragestellung fragestellungen vergleich richtung namen partner politik ' +
    'unternehmen sicherheit beziehung wahrnehmung einzelnen gesamt meldungen ' +
    // Wetter und Verkehr haben keine Meldung und vermischen sonst die Stichwörter des nächsten Beitrags
    'grad temperatur temperaturen tiefstemperaturen höchstwerte tiefstwerte wolken regen schnee sonne wind glätte nebel ' +
    'straße spur sperrung baustelle stau fahrbahn vorsicht fahrzeug norden süden osten westen werte blick ' +
    'montag dienstag mittwoch donnerstag freitag samstag sonntag zurzeit beginn umstände ' +
    'januar februar märz april mai juni juli august september oktober november dezember ' +
    'punkt bereich organisation zweifelsfall geschichte qualität info-radio ' +
    // Sendungs-Wörter
    'hauptstadtstudio ard-hauptstadtstudio korrespondent korrespondentin redaktion reporter reporterin'
  ).split(' '),
);

const WORD = /[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß-]*[A-Za-zÄÖÜäöüß]/g;

/** Stichwörter aus gehörtem Text: groß geschriebene Wörter ab 4 Buchstaben (Abkürzungen wie „BVG“ ab 2), ohne Füllwörter
 *  (am Satzanfang ist alles groß – typische Satzanfänge stehen deshalb mit in der Liste). Häufigstes zuerst, dann längstes. */
export function keywords(text: string, max = 3): string[] {
  const weight = new Map<string, { word: string; w: number }>();
  for (const m of text.matchAll(WORD)) {
    const t = m[0];
    const lower = t.toLowerCase();
    const caps = /^[A-ZÄÖÜ]{2,5}$/.test(t);
    const noun = /^[A-ZÄÖÜ]/.test(t) && (t.length >= 4 || caps);
    if (noun && !STOP.has(lower) && !PLAIN.has(lower)) {
      const cur = weight.get(lower) ?? { word: t, w: 0 };
      cur.w += 1;
      weight.set(lower, cur);
    }
  }
  return [...weight.values()]
    .sort((a, b) => b.w - a.w || b.word.length - a.word.length)
    .slice(0, max)
    .map((x) => x.word);
}

/** Thema aus gehörtem Text – nur mit mindestens 2 Stichwörtern (sonst zu wenig für eine Suche). Ohne Wörter, die beim
 *  Abgleich nicht zählen (EU, US, TV, s. `stems`): sie belegten sonst Plätze und landeten beim Sammeln doppelt im Thema */
export function heardTopic(text: string, max = 4): string | null {
  const words = keywords(text, max + 4)
    .filter((w) => stems(w).length > 0)
    .slice(0, max);
  return words.length >= 2 ? words.join(' · ') : null;
}

/** Geht es noch um dasselbe? (mindestens ein gemeinsamer Wortstamm) */
export function sameSubject(a: string, b: string): boolean {
  const sa = stems(a);
  return stems(b).some((w) => sa.some((x) => x.startsWith(w) || w.startsWith(x)));
}

/** Stichwörter eines Beitrags sammeln: neue vorn, doppelte (auch Wortstamm) nur einmal, höchstens `max` */
export function mergeTopic(old: string, topic: string, max = MAX_POOL): string {
  const out: string[] = [];
  for (const w of [...topic.split(' · '), ...old.split(' · ')])
    if (w && !out.some((x) => sameSubject(x, w)) && out.length < max) out.push(w);
  return out.join(' · ');
}
const MAX_POOL = 8;

/** Gemeinsame Wortstämme zweier Themen */
const overlap = (a: string, b: string) => {
  const sa = stems(a);
  return stems(b).filter((w) => sa.some((x) => x.startsWith(w) || w.startsWith(x))).length;
};

/** Läuft der Beitrag noch? Ohne Meldung reicht ein gemeinsames Wort. Mit Meldung braucht es zwei – gemeinsam mit dem
 *  Eintrag oder passend zur Meldung –, sonst bliebe die alte Meldung bei einem neuen Beitrag mit „Live“ stehen
 *  (z. B. „Haushalt · Bundestag“, danach „Bundestag · Fußball · Bayern“) */
function continues(e: TopicEntry, topic: string): boolean {
  if (!e.items.length) return sameSubject(e.topic, topic);
  const words = stems(topic);
  return overlap(e.topic, topic) >= 2 || e.items.some((n) => score(words, n).hits >= 2);
}

/** Gehörtes Thema ins Protokoll: neues oben; geht es noch um dasselbe, sammelt der Eintrag die neuen Stichwörter
 *  (ein Beitrag dauert Minuten, jedes 30-s-Fenster bringt andere Wörter – zusammen passen sie zur Meldung); höchstens 20 */
export function logHeard(log: readonly TopicEntry[], topic: string, now: number, max = MAX_TOPICS): TopicEntry[] {
  if (log[0] && continues(log[0], topic)) {
    const merged = mergeTopic(log[0].topic, topic);
    return merged === log[0].topic ? [...log] : [{ ...log[0], topic: merged }, ...log.slice(1)];
  }
  return [{ topic, at: new Date(now).toISOString(), items: [], heard: true }, ...log].slice(0, max);
}

/** Gehörte Themen ohne Meldung fallen nach `keepMs` weg, sobald etwas Neueres läuft (sonst Rauschen im Protokoll) */
export const dropUnmatched = (log: readonly TopicEntry[], now: number, keepMs: number): TopicEntry[] =>
  log.filter((e, i) => i === 0 || !e.heard || e.items.length > 0 || now - Date.parse(e.at) <= keepMs);
