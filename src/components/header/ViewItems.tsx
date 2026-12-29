import type { CalView } from '../../../shared/types';
import { useApp } from '../../ctx';
import { VIEW_LABEL } from '../../lib/date';

export const VIEWS: CalView[] = ['day', 'week', '2week', 'month'];

/** Menüzeilen „Tag, Woche, 2 Wochen, Monat“ (iPhone: in beiden Fassungen der Kopfzeile gleich) */
export function ViewItems({ onDone }: { onDone: () => void }) {
  const { cal, setCal } = useApp();
  return VIEWS.map((m) => (
    <button
      key={m}
      aria-pressed={cal.mode === m}
      className={`menu-item${cal.mode === m ? ' on' : ''}`}
      onClick={() => {
        setCal({ mode: m });
        onDone();
      }}
    >
      {VIEW_LABEL[m]}
    </button>
  ));
}
