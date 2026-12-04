import type { Member } from '../../shared/types';

/** Adresse, die den Stundenplan-Editor fuer eine Person oeffnet (Einstellungen → Familie). */
export const schoolEditLink = (memberId: string) => `#/school?edit=${encodeURIComponent(memberId)}`;

/**
 * Wen soll der Editor oeffnen? `undefined` = noch warten (Personen nicht geladen),
 * `null` = niemanden (kein/ungueltiger Parameter), sonst die Person.
 */
export function editTarget(hash: string, members: Member[]): Member | null | undefined {
  const id = new URLSearchParams(hash.split('?')[1] ?? '').get('edit');
  if (!id) return null;
  if (!members.length) return undefined;
  return members.find((m) => m.id === id) ?? null;
}
