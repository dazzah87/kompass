// Personen und Logins im Datenstand: anlegen und ohne Geheimnisse nach außen geben.
import { nextFreePastel } from '../shared/palette.ts';
import type { Member, User, UserPrivate } from '../shared/types.ts';
import { getDb, uid } from './store.ts';

/** Login ohne Passwort-Hash (für Antworten an die App) */
export const publicUser = ({ passwordHash: _p, ...u }: UserPrivate): User => u;

/** Legt eine Person mit der naechsten freien Pastellfarbe an. */
export function createMember(name: string, emoji = ''): Member {
  const db = getDb();
  const m: Member = { id: uid(), name: name.slice(0, 30), emoji, color: nextFreePastel(db.members.map((x) => x.color)) };
  db.members.push(m);
  return m;
}
