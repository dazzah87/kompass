// Schläft der Kompass-Rechner von selbst ein? Nur auf dem Mac (pmset), sonst unbekannt. Zwischengespeichert (10 Min.).
import { execFile } from 'node:child_process';
import { parsePmsetSleep } from '../shared/sleep.ts';

let cache: { at: number; minutes: number | null } | null = null;

export function macSleepMinutes(now = Date.now()): Promise<number | null> {
  if (process.platform !== 'darwin') return Promise.resolve(null);
  if (cache && now - cache.at < 10 * 60_000) return Promise.resolve(cache.minutes);
  return new Promise((resolve) => {
    execFile('/usr/bin/pmset', ['-g'], { timeout: 2000 }, (err, out) => {
      const minutes = err ? null : parsePmsetSleep(String(out));
      cache = { at: now, minutes };
      resolve(minutes);
    });
  });
}
