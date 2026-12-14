// Blättern im Kalender und im Stundenplan: Datum und Ansicht (Tag/Woche/…), aus der App-Hülle herausgelöst.
import { startOfDay } from 'date-fns';
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import type { CalView } from '../../shared/types';
import type { View } from '../ctx';
import { schoolEntry, schoolStep, schoolToday } from '../lib/schoolWeek';

export type CalState = { anchor: Date; mode: CalView | null };

/** `startView` gilt, solange niemand eine Ansicht gewählt hat; der Stundenplan blättert für sich und immer wochenweise.
 *  `fromToday` (Gerät: „Woche ab heute“): Woche/2 Wochen beginnen heute statt Montag – nicht im Stundenplan (Mo–Fr). */
export function useCalNav(view: View, startView: CalView, fromToday = false) {
  const [cal, setCalState] = useState<CalState>({ anchor: new Date(), mode: null });
  const school = view === 'school';
  const mode = school ? 'week' : (cal.mode ?? startView);
  // am Wochenende beginnt der Stundenplan mit der kommenden Woche (src/lib/schoolWeek.ts)
  const [schoolAnchor, setSchoolAnchor] = useState(() => schoolToday(new Date()));
  // nur beim Öffnen des Stundenplans
  useLayoutEffect(() => {
    if (school) setSchoolAnchor(schoolEntry(cal.anchor, new Date()));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cal.anchor bewusst nicht: nur beim Öffnen
  }, [school]);
  const setCal = useCallback(
    (p: Partial<{ anchor: Date; mode: CalView }>) => {
      if (!school) setCalState((c) => ({ ...c, ...p }));
      else if (p.anchor) setSchoolAnchor(schoolStep(p.anchor, new Date()));
    },
    [school],
  );
  // Tagwechsel setzt den Anker neu (Shell) ⇒ „heute“ wird hier mit neu berechnet
  const nav = useMemo(
    () => ({ anchor: school ? schoolAnchor : cal.anchor, mode, school, from: fromToday && !school ? startOfDay(new Date()) : null }),
    [school, schoolAnchor, cal.anchor, mode, fromToday],
  );
  /** setCalState: Startansicht und Tagwechsel setzen den Kalender direkt (auch während der Stundenplan offen ist) */
  return { nav, setCal, setCalState };
}
