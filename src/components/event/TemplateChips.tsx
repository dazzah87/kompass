// „Neuer Termin“: beim Tippen des Titels passende frühere Termine als Knöpfe. Antippen übernimmt Titel, Personen,
// Dauer und Ort (Datum und Beginn bleiben). Nichts zu pflegen – die Liste entsteht aus den vorhandenen Terminen.
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { matchTemplates, type EventTemplate } from '../../../shared/templates';
import { api } from '../../api';

const length = (t: EventTemplate) =>
  t.allDay
    ? t.minutes >= 2880
      ? `${Math.round(t.minutes / 1440)} Tage`
      : 'ganztägig'
    : t.minutes % 60
      ? `${t.minutes} Min`
      : `${t.minutes / 60} Std`;

export function TemplateChips({ query, onPick }: { query: string; onPick: (t: EventTemplate) => void }) {
  // Teil der Termine: ändert sich ein Termin (Live-Sync „events“), wird die Liste neu geholt
  const { data } = useQuery({ queryKey: ['events', 'templates'], queryFn: api.eventTemplates, staleTime: 5 * 60_000 });
  const hits = matchTemplates(data ?? [], query);
  if (!hits.length) return null;
  return (
    <div className="tpl-chips" role="group" aria-label="Wie früher">
      {hits.map((t) => (
        <button key={t.title} type="button" className="btn ghost sm tpl-chip" onClick={() => onPick(t)}>
          <History size={14} aria-hidden /> <span className="tpl-t">{t.title}</span>
          <span className="tpl-m">{[length(t), t.location].filter(Boolean).join(' · ')}</span>
        </button>
      ))}
    </div>
  );
}
