// Live-Verbindung zum Server (Server-Sent Events): Aenderungen anderer Geraete laden die betroffenen Daten neu.
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Topic } from '../../shared/types';

// users -> auch members: ein geaenderter Login aendert das „Eltern“-Kennzeichen der Personen
const AFFECTS: Record<Topic, string[]> = {
  settings: ['settings'], members: ['members', 'todos', 'events'], calendars: ['calendars', 'sync', 'events'],
  events: ['events'], todos: ['todos', 'stars'], meals: ['meals'], users: ['users', 'auth', 'members'], timetables: ['timetables'],
  rewards: ['rewards', 'stars'], contacts: ['contacts'],
};
/** Live-Verbindung: Aenderungen von anderen Geraeten (iPhone, App) erscheinen sofort. */
export function useLive() {
  const qc = useQueryClient();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let es: EventSource | null = null;
    let retry: number | undefined;
    const open = () => {
      es = new EventSource('/api/stream');
      es.addEventListener('hello', () => { setOnline(true); void qc.invalidateQueries(); });
      es.addEventListener('change', (e) => {
        for (const k of AFFECTS[(e as MessageEvent).data as Topic] ?? []) void qc.invalidateQueries({ queryKey: [k] });
      });
      es.onerror = () => {
        setOnline(false);
        es?.close();
        void qc.invalidateQueries({ queryKey: ['auth'] }); // evtl. abgemeldet
        retry = window.setTimeout(open, 5000);
      };
    };
    open();
    return () => { es?.close(); clearTimeout(retry); };
  }, [qc]);
  return online;
}
