// Urlaub gemeinsam (rein): Trägt jemand Urlaub für genau die Tage ein, an denen schon ein eigener Kompass-Urlaub
// eines anderen steht, wird daraus ein Eintrag „Urlaub gemeinsam“ statt zwei getrennter.
import type { LocalEvent } from './types.ts';

type Vac = Pick<LocalEvent, 'title' | 'start' | 'end' | 'allDay' | 'memberIds' | 'repeat' | 'vacation' | 'schoolFree'>;

const day = (iso: string) => iso.slice(0, 10);
const generic = (t: string) => /^urlaub$/i.test(t.trim());

/** Einfacher Urlaub: ganztägig, keine Serie */
const plain = (e: Vac) => Boolean(e.vacation) && e.allDay && e.repeat === 'none';

/** Vorhandener Urlaub über genau dieselben Tage, mit dem ein neuer zusammengelegt wird (sonst undefined).
 *  Nicht bei unterschiedlichem „Schulfrei“: sonst ginge der Schalter verloren oder gälte für weitere Personen. */
export function vacationToJoin<T extends Vac>(events: T[], add: Vac): T | undefined {
  if (!plain(add)) return undefined;
  return events.find(
    (e) => plain(e) && day(e.start) === day(add.start) && day(e.end) === day(add.end) && Boolean(e.schoolFree) === Boolean(add.schoolFree),
  );
}

/** Zusammengelegt: alle Personen, Name „Urlaub gemeinsam“ – ein eigener Name (z. B. „Ostsee“) bleibt erhalten.
 *  Ist einer der beiden für die ganze Familie (niemand gewählt), gilt der gemeinsame für alle. */
export function joinVacation(prev: Vac, add: Vac): { title: string; memberIds: string[] } {
  const family = prev.memberIds.length === 0 || add.memberIds.length === 0;
  const memberIds = family ? [] : [...new Set([...prev.memberIds, ...add.memberIds])];
  const title = generic(prev.title) && generic(add.title) ? 'Urlaub gemeinsam' : generic(prev.title) ? add.title : prev.title;
  return { title, memberIds };
}
