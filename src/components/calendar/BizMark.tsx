// Dienstlich (Dienstreise, Tagung, DGP, Arbeitsessen …): Koffer bzw. Besteck vor dem Titel – in Woche, Monat, Tag und iPhone-Liste gleich.
// Am Termin mit Uhrzeit zusätzlich „… auch weg“, wenn der andere Elternteil zur selben Zeit dienstlich weg ist.
import { Briefcase, Utensils } from 'lucide-react';
import { useMemo } from 'react';
import { alsoAway } from '../../../shared/away';
import { isBusiness, isMeal } from '../../../shared/business';
import type { CalendarEvent, Member } from '../../../shared/types';
import { careGivers } from '../../../shared/vacationCare';
import { dayKey } from '../../lib/date';

export function BizMark({ e, size = 14 }: { e: Pick<CalendarEvent, 'title' | 'origin' | 'allDay'>; size?: number }) {
  if (!isBusiness(e)) return null;
  const Icon = isMeal(e) ? Utensils : Briefcase;
  return <Icon size={size} strokeWidth={2.4} className="biz-mark" aria-label="dienstlich" role="img" />;
}

/** Je dienstlichem Termin die Namen der anderen Eltern, die zur selben Zeit dienstlich weg sind */
export function useAlsoAway(events: CalendarEvent[], members: Member[]): Map<string, string> {
  return useMemo(() => {
    const parents = careGivers(members, dayKey(new Date())).map((m) => m.id);
    const out = new Map<string, string>();
    if (parents.length < 2) return out;
    for (const e of events) {
      const ids = alsoAway(e, events, parents);
      if (ids.length)
        out.set(
          e.id,
          ids
            .map((id) => members.find((m) => m.id === id)?.name)
            .filter(Boolean)
            .join(' und '),
        );
    }
    return out;
  }, [events, members]);
}
