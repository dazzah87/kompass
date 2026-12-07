// Routinen-Uhr: aktuelle Uhrzeit (minütlich) – und beim Wechsel der Routine (z. B. 18:00) die Aufgaben neu laden,
// damit die wieder offenen Aufgaben der neuen Routine sofort erscheinen (der Server öffnet sie zu ihrer Uhrzeit).
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { activeRoutines, hhmm, type Routine } from '../../shared/routines';
import { useNow } from './time';

export function useRoutineClock(routines: Routine[]) {
  const now = useNow(60_000);
  const time = hhmm(now);
  const qc = useQueryClient();
  const key = activeRoutines(routines, time);
  const prev = useRef(key);
  useEffect(() => {
    if (prev.current === key) return;
    prev.current = key;
    void qc.invalidateQueries({ queryKey: ['todos'] });
  }, [key, qc]);
  return { now, time };
}
