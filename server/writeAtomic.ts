// Datei sicher ersetzen: erst Zwischendatei, fsync, dann in einem Schritt umbenennen.
import { closeSync, fsyncSync, openSync, renameSync, writeFileSync } from 'node:fs';

/** Schreibt erst eine Zwischendatei, zwingt sie auf die Platte (fsync) und ersetzt dann in einem Schritt:
 *  Strom weg oder Absturz mitten im Schreiben lässt die bisherige Datei heil. */
export function writeAtomic(file: string, text: string) {
  const tmp = `${file}.tmp`;
  const fd = openSync(tmp, 'w', 0o600); // enthaelt Passwort-Hashes
  // writeFileSync schreibt so lange, bis alles drin ist (writeSync allein darf bei fast voller Platte still kürzen)
  try { writeFileSync(fd, text); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tmp, file);
}
