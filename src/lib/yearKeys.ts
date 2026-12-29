// Jahr unter „Vorfreude“ mit der Tastatur: Pfeile wandern Tag für Tag bzw. Woche für Woche, Pos1/Ende an Monatsanfang/-ende (rein).
import { addDay } from '../../shared/zone';

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** Nächster Tag für diese Taste, null = Taste gehört nicht dazu oder führt aus dem gezeigten Zeitraum (`first` … `last`) hinaus */
export function yearKeyDay(key: string, day: string, first: string, last: string): string | null {
  const step = STEP[key];
  let next: string;
  if (step) next = addDay(day, step);
  else if (key === 'Home') next = `${day.slice(0, 7)}-01`;
  else if (key === 'End') {
    next = day;
    for (let d = day; d.slice(0, 7) === day.slice(0, 7); d = addDay(d, 1)) next = d;
  } else return null;
  return next < first || next > last ? null : next;
}
