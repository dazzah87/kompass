// Echte Fälle aus dem Server-Protokoll (shared/addons/news/news-cases.txt): jede Änderung am Abgleich von „Kurz gemeldet“ muss alle
// bisherigen Treffer halten und darf keinen bekannten Fehltreffer zurückbringen.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { keywords } from './heard.ts';
import { matchTopic, type NewsEntry } from './news.ts';

const LINE =
  /Gehört (?:mit|ohne) Meldung: „(.+?)“ (?:→ „(.+?)“(?: \(Kurztext: (.+)\))?$|\(am nächsten: „(.+?)“, \d+ Stichworte?(?:; Kurztext: (.+?))?\))/;

/** Fall aus einer Zeile der Datei; Kurztext = die Wörter, die dort standen (mehr braucht der Abgleich nicht) */
export function parseCase(line: string) {
  const m = LINE.exec(line);
  if (!/^[+-] /.test(line) || !m) throw new Error(`Zeile nicht lesbar: ${line}`);
  const text = m[3] ?? m[5];
  return { want: line[0] === '+', topic: m[1]!, title: (m[2] ?? m[4])!, text: text ? text.split(', ').join('. ') : null };
}

const cases = readFileSync(new URL('./news-cases.txt', import.meta.url), 'utf8')
  .split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map(parseCase);
const entry = (c: { title: string; text: string | null }): NewsEntry => ({ title: c.title, text: c.text, at: null, source: 'tagesschau' });
const titles = [...new Set(cases.map((c) => c.title))];

describe('Kurz gemeldet: echte Fälle aus dem Server-Protokoll', () => {
  it('Datei lesbar: Treffer- und ohne-Meldung-Zeilen, mit und ohne Kurztext', () => {
    expect(parseCase('+ 10:00 [home] Gehört mit Meldung: „A · B“ → „Titel: x“ (Kurztext: Foo, Bar)')).toEqual({
      want: true,
      topic: 'A · B',
      title: 'Titel: x',
      text: 'Foo. Bar',
    });
    expect(parseCase('- 10:00 [home] Gehört ohne Meldung: „A“ (am nächsten: „T“, 2 Stichworte; Kurztext: Foo)')).toEqual({
      want: false,
      topic: 'A',
      title: 'T',
      text: 'Foo',
    });
    expect(() => parseCase('+ [home] Gehört: „A“')).toThrow();
    expect(cases.filter((c) => c.want).length).toBeGreaterThan(3);
    expect(cases.filter((c) => !c.want).length).toBeGreaterThan(3);
  });
  it.each(cases.map((c) => [c.want ? 'passt' : 'passt nicht', c.topic, c.title, c] as const))('%s: „%s“ → „%s“', (_, topic, title, c) => {
    const heard = keywords(topic, 8).join(' · '); // Füllwörter von heute fallen heraus, wie beim Mithören
    const others = titles.filter((t) => t !== title).map((t) => entry({ title: t, text: null }));
    expect(matchTopic(heard, [entry(c)], others, 0).length > 0).toBe(c.want);
  });
});
