// „Letzter Stand bei Ausfall“: geladene Familiendaten dieses Logins auf dem Gerät merken und beim Start sofort zeigen.
// Was gemerkt wird (und was nie): src/lib/snapshot.ts. Abgemeldet ⇒ gelöscht. Neu geladen wird trotzdem sofort –
// der gemerkte Stand ist nur die Brücke, bis der Kompass-Rechner antwortet (oder wenn er gerade nicht erreichbar ist).
import type { QueryClient } from '@tanstack/react-query';
import { makeSnapshot, readSnapshot, SNAPSHOT_KEY, userOf, type Entry } from './snapshot';
import { appTag } from './version';

/** Eigener App-Stand (fehlt in Unit-Tests ohne Vite): gemerkter Stand gilt nur für genau diesen */
const BUILD = typeof __APP_VERSION__ === 'string' ? appTag({ version: __APP_VERSION__, ...__APP_GIT__ }) : '';

const store = {
  get: () => {
    try {
      return localStorage.getItem(SNAPSHOT_KEY);
    } catch {
      return null;
    }
  },
  // voll oder privater Modus: dann eben ohne – aber den alten Stand löschen, sonst zeigt das Gerät beim nächsten
  // Ausfall wochenalte Termine, als wären sie aktuell
  set: (v: string) => {
    try {
      localStorage.setItem(SNAPSHOT_KEY, v);
    } catch {
      store.drop();
    }
  },
  drop: () => {
    try {
      localStorage.removeItem(SNAPSHOT_KEY);
    } catch {
      /* egal */
    }
  },
};

/** Beim Start (vor dem ersten Zeichnen): gemerkten Stand zurücklegen, danach Änderungen laufend merken */
export function keepOffline(qc: QueryClient, now = Date.now(), app = BUILD) {
  const snap = readSnapshot(store.get(), now, app);
  // als „alt“ markiert (updatedAt = damals) ⇒ alles wird beim Anzeigen sofort neu geladen
  if (snap) for (const e of snap.entries) qc.setQueryData(e.key, e.data, { updatedAt: e.at });
  else store.drop();

  let timer: number | undefined;
  const save = () => {
    timer = undefined;
    const user = userOf(qc.getQueryData(['auth']));
    if (!user) return store.drop(); // abgemeldet ⇒ nichts auf dem Gerät lassen
    const entries: Entry[] = qc
      .getQueryCache()
      .getAll()
      .filter((q) => q.state.status === 'success' && q.state.data !== undefined)
      .map((q) => ({ key: q.queryKey, data: q.state.data, at: q.state.dataUpdatedAt }));
    store.set(JSON.stringify(makeSnapshot(user, entries, Date.now(), app)));
  };
  qc.getQueryCache().subscribe((ev) => {
    if (ev.type !== 'updated' || ev.action.type !== 'success') return;
    // abgemeldet (auch: Sitzung abgelaufen): sofort löschen, nicht erst nach der Wartezeit
    if (ev.query.queryKey[0] === 'auth' && !userOf(ev.query.state.data)) {
      clearTimeout(timer);
      timer = undefined;
      return store.drop();
    }
    timer ??= window.setTimeout(save, 2000); // gebündelt: höchstens alle 2 s
  });
}
