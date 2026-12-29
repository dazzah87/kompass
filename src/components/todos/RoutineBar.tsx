// Aufgaben-Tafel: oben Routine wählen („Alle“, „Morgenroutine“ …) und Hinweis auf Routinen, die gerade nicht dran sind.
import { Clock } from 'lucide-react';
import type { Routine } from '../../../shared/routines';
import { SlideMark } from '../SlideMark';

/** Nur Routinen, die auch Aufgaben haben; value = gewählte Routine (null = alle) */
export function RoutineBar({
  routines,
  value,
  onChange,
}: {
  routines: Routine[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  if (!routines.length) return null;
  return (
    <SlideMark className="seg routine-bar" role="radiogroup" aria-label="Routine">
      {[null, ...routines].map((r) => {
        const on = value === (r?.id ?? null);
        return (
          <button
            key={r?.id ?? 'all'}
            type="button"
            role="radio"
            aria-checked={on}
            className={on ? 'on' : ''}
            onClick={() => onChange(r?.id ?? null)}
          >
            {r?.name ?? 'Alle'}
          </button>
        );
      })}
    </SlideMark>
  );
}

/** „Abendroutine ab 18:00 · 3 Aufgaben“ – antippen zeigt sie (blass) auch jetzt */
export function RoutineLater({ items, onPick }: { items: { routine: Routine; count: number }[]; onPick: (id: string) => void }) {
  return items.map(({ routine: r, count }) => {
    const when = `ab ${r.from} · ${count === 1 ? '1 Aufgabe' : `${count} Aufgaben`}`;
    return (
      <button key={r.id} type="button" className="btn ghost routine-later" onClick={() => onPick(r.id)} aria-label={`${r.name} ${when}`}>
        <Clock size={20} aria-hidden />
        <span>
          <b>{r.name}</b>
          <small>{when}</small>
        </span>
      </button>
    );
  });
}
