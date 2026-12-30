// Hilfsprogramme für „Kurz gemeldet“ (scripts/listen.py, scripts/sense.py): starten und beenden.
import { spawn } from 'node:child_process';
import { childEnv } from '../../childEnv.ts';

/** Was Mithören und Sinn-Vergleich vom laufenden Programm brauchen (in Tests nachgebildet) */
export type Child = {
  stdin?: NodeJS.WritableStream | null;
  stdout: NodeJS.ReadableStream | null;
  stderr: NodeJS.ReadableStream | null;
  kill: (signal?: NodeJS.Signals) => boolean;
  on: (ev: 'close' | 'error', f: (e?: unknown) => void) => unknown;
};
export type Spawn = (bin: string, args: string[]) => Child;

export const spawnHelper: Spawn = (bin, args) => spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'], env: childEnv() });

/** So lange darf es nach dem Beenden noch brauchen, dann hart beenden (hängt z. B. in der Erkennung) */
const KILL_MS = 5_000;

/** Beenden: erst höflich, und ist es nach KILL_MS noch da, hart */
export function endChild(c: Child) {
  let closed = false;
  c.on('close', () => (closed = true));
  c.kill();
  setTimeout(() => closed || c.kill('SIGKILL'), KILL_MS).unref();
}
