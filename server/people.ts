// Personen und Logins im Datenstand: anlegen und ohne Geheimnisse nach außen geben.
import { nextFreePastel } from '../shared/palette.ts';
import { isKidAmong } from '../shared/timetable.ts';
import type { Member, User, UserPrivate } from '../shared/types.ts';
import { careGivers } from '../shared/vacationCare.ts';
import { today } from './config.ts';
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

/** Hat die Person einen Eltern-Login (Superadmin/Eltern, nicht das Wand-iPad)? */
export const hasParentLogin = (memberId: string) => getDb().users.some((u) => u.memberId === memberId && u.role !== 'display');

/** Eltern (heute) – dieselbe Regel wie in der Urlaubsplanung */
export const parentMembers = (day = today()): Member[] => careGivers(withParent(), day);

/** Personen mit Eltern-Markierung wie in GET /members */
const withParent = () => getDb().members.map((m) => ({ ...m, parent: hasParentLogin(m.id) }));

/** Kind = ohne Eltern-Login, nicht Verwandte, nicht volljährig – die eine Regel für Stundenplan, Sterne und Erinnerungen */
export const isKid = (m: Member, day = today()) => isKidAmong({ ...m, parent: hasParentLogin(m.id) }, withParent(), day);

/** Ids aller Kinder (heute) */
export const kidIds = (day = today()): Set<string> => {
  const all = withParent();
  return new Set(all.filter((m) => isKidAmong(m, all, day)).map((m) => m.id));
};
