// Ein Rahmen für Hintergrundaufgaben (Kalender-Abgleich, Cookidoo, Plex …): fester Takt, nie zweimal gleichzeitig,
// Fehler mit Grund ins Protokoll, letzter Erfolg für die Zustands-Übersicht (server/jobs.ts). Neue Aufgaben nur hierüber.
import { errorKind, messageOf } from './errorKind.ts';

export interface JobSpec {
  /** Name im Protokoll und für lastOk() */
  name: string;
  /** Takt in ms */
  every: number;
  /** erster Lauf nach dem Start (ms) */
  first: number;
  /** eine Runde; wirft bei Fehler (dann zählt sie nicht als geklappt) */
  run: () => Promise<unknown>;
}

const okAt = new Map<string, string>();
const busy = new Set<string>();

/** Zuletzt ganz geklappt (ISO-Zeit), null = seit dem Start noch nie */
export const lastOk = (name: string): string | null => okAt.get(name) ?? null;

/** Eine Runde jetzt (läuft schon eine, wird sie nicht doppelt gestartet); Fehler landen im Protokoll, nie beim Aufrufer */
export async function runJob(spec: Pick<JobSpec, 'name' | 'run'>, now = () => new Date()): Promise<boolean> {
  if (busy.has(spec.name)) return false;
  busy.add(spec.name);
  try {
    await spec.run();
    okAt.set(spec.name, now().toISOString());
    return true;
  } catch (e) {
    console.warn(`[${spec.name}] ${messageOf(e)} (${errorKind(e)})`);
    return false;
  } finally {
    busy.delete(spec.name);
  }
}

/** Aufgabe starten: erster Lauf nach `first`, dann alle `every`. Hält den Prozess nicht am Leben. */
export function startJob(spec: JobSpec): () => void {
  const first = setTimeout(() => void runJob(spec), spec.first);
  const timer = setInterval(() => void runJob(spec), spec.every);
  first.unref();
  timer.unref();
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}

/** Nur für Tests: Zustand vergessen */
export function resetJobs() {
  okAt.clear();
  busy.clear();
}
