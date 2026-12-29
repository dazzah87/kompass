// Datei sicher ersetzen: erst Zwischendatei, fsync, dann in einem Schritt umbenennen.
import { closeSync, fsyncSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs';

/** Schreibt erst eine Zwischendatei, zwingt sie auf die Platte (fsync) und ersetzt dann in einem Schritt:
 *  Strom weg oder Absturz mitten im Schreiben lässt die bisherige Datei heil. `tmp`: eigener Name der Zwischendatei (gleicher Ordner). */
export function writeAtomic(file: string, data: string | Uint8Array, tmp = `${file}.tmp`) {
  try {
    const fd = openSync(tmp, 'w', 0o600); // enthaelt Passwort-Hashes
    // writeFileSync schreibt so lange, bis alles drin ist (writeSync allein darf bei fast voller Platte still kürzen)
    try {
      writeFileSync(fd, data);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tmp, file);
  } catch (e) {
    // halbe Zwischendatei nicht liegen lassen (belegt sonst Platz auf voller Platte); der eigentliche Fehler bleibt der gemeldete
    try {
      rmSync(tmp, { force: true });
    } catch {
      /* z. B. Ordner schreibgeschützt: Grund steht schon in e */
    }
    throw e;
  }
}
