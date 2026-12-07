// Gesicht einer Person ohne Foto und ohne Symbol (rein): Anfangsbuchstabe auf der Personenfarbe (wie im Entwurf).
// Beginnen zwei Namen gleich (Dora, Dina), kommt der erste Buchstabe dazu, der sie unterscheidet: „Do“ und „Di“.
import type { Member } from './types.ts';

const letters = (name: string) => [...name.normalize('NFC')].filter((c) => /\p{L}|\p{N}/u.test(c));
const up = (c: string) => c.toLocaleUpperCase('de-DE');
const low = (c: string) => c.toLocaleLowerCase('de-DE');

/** Erster Buchstabe des Namens, groß (auch bei „Ömer“ oder Emoji davor); kein Buchstabe ⇒ „?“ */
export function initialOf(name: string): string {
  const l = letters(name);
  return l.length ? up(l[0]!) : '?';
}

/** Kürzel aller Personen ohne Foto und Symbol: ein Buchstabe, bei gleichem Anfang zwei (erster + erster unterscheidender) */
export function initialsOf(members: Pick<Member, 'id' | 'name' | 'emoji' | 'photo'>[]): Map<string, string> {
  const plain = members.filter((m) => !m.photo && !m.emoji);
  const out = new Map<string, string>();
  for (const m of plain) {
    const first = initialOf(m.name);
    const twins = plain.filter((o) => o.id !== m.id && initialOf(o.name) === first);
    if (!twins.length) { out.set(m.id, first); continue; }
    const mine = letters(m.name).map(low);
    const others = twins.map((o) => letters(o.name).map(low));
    // erste Stelle (ab der zweiten), an der sich der Name von allen gleich beginnenden unterscheidet
    const i = mine.findIndex((c, k) => k > 0 && others.every((o) => o[k] !== c));
    out.set(m.id, i > 0 ? first + mine[i] : first + (mine[1] ?? ''));
  }
  return out;
}

/** Kurzform für Texte („🦊 Nutzer 1“ bzw. ohne Symbol nur „Nutzer 1“). Mit Foto nur der Name: das Symbol gilt dann nicht mehr. */
export const memberLabel = (m: Pick<Member, 'emoji' | 'name'> & { photo?: Member['photo'] }) => (m.emoji && !m.photo ? `${m.emoji} ${m.name}` : m.name);
