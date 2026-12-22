// Daten neu laden, weil sich am Server etwas geändert hat – auch wenn der allererste Abruf gerade noch läuft.
import type { QueryClient } from '@tanstack/react-query';

/** Ein laufender erster Abruf wird von React Query nicht neu gestartet, sondern abgewartet. Hat der Server ihn schon vor der
 *  Änderung beantwortet, fehlte sie bis zum nächsten Laden (z. B. neue Aufgabe vom Handy, während das Wand-iPad „Aufgaben“ öffnet).
 *  Deshalb solche Abfragen danach noch einmal laden. Ohne `key`: alle. */
export async function refreshQueries(qc: QueryClient, key?: string): Promise<void> {
  const filter = key === undefined ? {} : { queryKey: [key] };
  const first = qc.getQueryCache().findAll({ ...filter, fetchStatus: 'fetching', predicate: (q) => q.state.data === undefined });
  await qc.invalidateQueries(filter);
  await Promise.all(first.map((q) => qc.invalidateQueries({ queryKey: q.queryKey, exact: true })));
}
