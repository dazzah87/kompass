// Live-Verbindung zum Server (Server-Sent Events): Aenderungen anderer Geraete laden die betroffenen Daten neu.
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { LIVE_PING_MS, liveIsStale } from '../../shared/live';
import type { Topic } from '../../shared/types';
import { checkForUpdate } from '../lib/swUpdate';
import { AFFECTS } from '../lib/queryKeys';
import { refreshQueries } from '../lib/refreshQueries';

/** Live-Verbindung: Aenderungen von anderen Geraeten (iPhone, App) erscheinen sofort. */
export function useLive() {
  const qc = useQueryClient();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let es: EventSource | null = null;
    let retry: number | undefined;
    let connected = false;
    const started = Date.now();
    let lastSeen = Date.now();
    const alive = () => {
      lastSeen = Date.now();
    };
    const open = () => {
      clearTimeout(retry);
      alive();
      es = new EventSource('/api/stream');
      es.addEventListener('hello', () => {
        alive();
        setOnline(true);
        // Erste Verbindung: Was seit dem Öffnen schon geladen wurde oder gerade lädt, ist frisch – sonst fragt die App alles doppelt ab
        if (connected) void refreshQueries(qc);
        else void qc.invalidateQueries({ predicate: (q) => q.state.data !== undefined && q.state.dataUpdatedAt < started });
        // Wieder verbunden (z. B. Kompass-Rechner nach „npm run update“ neu gestartet) ⇒ gleich nach neuer Version sehen
        if (connected) void checkForUpdate();
        connected = true;
      });
      es.addEventListener('ping', alive);
      es.addEventListener('change', (e) => {
        alive();
        for (const k of AFFECTS[(e as MessageEvent).data as Topic] ?? []) void refreshQueries(qc, k);
      });
      es.onerror = () => {
        setOnline(false);
        es?.close();
        void qc.invalidateQueries({ queryKey: ['auth'] }); // evtl. abgemeldet
        clearTimeout(retry);
        retry = window.setTimeout(open, 5000);
      };
    };
    // Herzschlag: Safari hält eine still abgerissene Verbindung sonst für offen (kein onerror) ⇒ selbst neu verbinden
    const watch = () => {
      if (!es || es.readyState === EventSource.CLOSED || !liveIsStale(lastSeen, Date.now())) return;
      es.close();
      open();
    };
    const timer = window.setInterval(watch, LIVE_PING_MS);
    const wake = () => {
      if (document.visibilityState === 'visible') watch();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', wake);
    window.addEventListener('online', watch);
    open();
    return () => {
      es?.close();
      clearTimeout(retry);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pageshow', wake);
      window.removeEventListener('online', watch);
    };
  }, [qc]);
  return online;
}
