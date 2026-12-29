// Sterne (Eltern): je Kind mit Sternen neu bei 0 beginnen – mit „Rückgängig“ statt Rückfrage.
import { useQueryClient } from '@tanstack/react-query';
import { isKidAmong } from '../../../shared/timetable';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { dayKey } from '../../lib/date';
import { useStars } from '../../hooks';
import { useUndo } from '../../useUndo';
import { Card, SetRow } from './common';

export function StarsSettings() {
  const { members } = useApp();
  const stars = useStars().data;
  const undo = useUndo();
  const qc = useQueryClient();
  const key = (id: string) => `stars:${id}`;
  const today = dayKey(new Date());
  // nur Kinder (alte Sterne von Eltern aus der Zeit davor bleiben unsichtbar)
  const withStars = members.filter((m) => isKidAmong(m, members, today) && ((stars?.[m.id]?.total ?? 0) > 0 || undo.hidden(key(m.id))));
  if (!withStars.length) return null;
  const reset = (id: string, name: string) =>
    undo.later(key(id), `Sterne von ${name} auf 0 gesetzt`, () =>
      api.resetStars(id).finally(() => qc.invalidateQueries({ queryKey: ['stars'] })),
    );
  return (
    <Card title="Sterne" hint="Auf 0 setzen löscht auch Wochenziel-Stand, Stufe und eingelöste Belohnungen.">
      {withStars.map((m) => {
        const pending = undo.hidden(key(m.id));
        const total = pending ? 0 : (stars?.[m.id]?.total ?? 0);
        return (
          <SetRow key={m.id} title={m.name} hint={`⭐ ${total}`}>
            <button type="button" className="btn ghost sm" disabled={pending} onClick={() => reset(m.id, m.name)}>
              Auf 0 setzen
            </button>
          </SetRow>
        );
      })}
    </Card>
  );
}
