// Gesicht einer Person ohne Foto und ohne Symbol (rein): Anfangsbuchstabe auf der Personenfarbe (wie im Entwurf).
import type { Member } from './types.ts';

/** Erster Buchstabe des Namens, groß (auch bei „Ömer“ oder Emoji davor); kein Buchstabe ⇒ „?“ */
export function initialOf(name: string): string {
  const m = /\p{L}|\p{N}/u.exec(name.normalize('NFC'));
  return m ? m[0].toLocaleUpperCase('de-DE') : '?';
}

/** Kurzform für Texte („🦊 Nutzer 1“ bzw. ohne Symbol nur „Nutzer 1“) */
export const memberLabel = (m: Pick<Member, 'emoji' | 'name'>) => (m.emoji ? `${m.emoji} ${m.name}` : m.name);

/** Symbol oder Anfangsbuchstabe – für Stellen, die nur ein Zeichen zeigen */
export const memberMark = (m: Pick<Member, 'emoji' | 'name'>) => m.emoji || initialOf(m.name);
