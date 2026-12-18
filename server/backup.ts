// Automatische Sicherungen von data/db.json (taeglich, 14 Tage) und Wiederherstellung bei defekter Datei.
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import { today } from './config.ts';

/** Automatische Sicherungen von db.json: eine pro Tag, die neuesten KEEP bleiben. */
export const KEEP_BACKUPS = 14;
const NAME = /^db-\d{4}-\d{2}-\d{2}\.json$/;

export const backupDir = (dataDir: string) => join(dataDir, 'backups');

/** Sichert db.json einmal pro Tag (erster Aufruf des Tages) und raeumt alte Sicherungen auf. */
export function dailyBackup(dataDir: string, dbFile: string, now = new Date()): string | null {
  if (!existsSync(dbFile)) return null;
  const dir = backupDir(dataDir);
  const file = join(dir, `db-${today(now)}.json`);
  if (existsSync(file)) return null;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  copySafely(dbFile, file);
  // Die Sicherung steht – scheitert nur das Aufräumen alter Kopien, ist das keine „Sicherung klappt nicht“-Meldung wert
  for (const old of listBackups(dataDir, now).slice(KEEP_BACKUPS)) {
    try {
      unlinkSync(join(dir, old));
    } catch (e) {
      console.warn(`[backup] alte Sicherung ${old} ließ sich nicht löschen: ${(e as Error).message}`);
    }
  }
  pruneOneTimeCopies(dataDir, now);
  return file;
}

/** Einmalige Kopien (vor Updates, vor dem Zurückspielen) bleiben ONE_TIME_DAYS Tage, die neuesten ONE_TIME_KEEP je Art immer.
 *  Ältere stammen teils von vor der Verschlüsselung und enthalten Kalenderzugänge und -Links im Klartext. */
export const ONE_TIME_DAYS = 60;
export const ONE_TIME_KEEP = 3;
const ONE_TIME = [/^vor-update-v\d+-(\d{13})\.json$/, /^vor-wiederherstellung-(\d{13})(?:\.json|-fotos)$/];

/** Beiseitegelegter Schlüssel einer Wiederherstellung (liegt in data/, nie neben den Sicherungen) */
const OLD_KEY = /^secret\.key\.vor-wiederherstellung-(\d{13})$/;

/** Räumt alte einmalige Kopien auf, auch beiseitegelegte Schlüssel (in data/). Scheitert etwas, bleibt es liegen und
 *  wird gemeldet – nie ein Fehler nach außen (die Sicherung des Tages steht dann schon). Gibt die gelöschten Namen zurück. */
export function pruneOneTimeCopies(dataDir: string, now = new Date()): string[] {
  const gone: string[] = [];
  const remove = (base: string, n: string) => {
    try {
      rmSync(join(base, n), { recursive: true, force: true });
      gone.push(n);
    } catch (e) {
      console.warn(`[backup] alte Kopie ${n} ließ sich nicht löschen: ${(e as Error).message}`);
    }
  };
  const list = (d: string) => {
    try {
      return existsSync(d) ? readdirSync(d) : [];
    } catch {
      return [];
    }
  };
  const old = (names: string[], re: RegExp) => {
    const stamps = [...new Set(names.map((n) => re.exec(n)?.[1]).filter((s): s is string => !!s))].sort().reverse();
    const drop = new Set(stamps.slice(ONE_TIME_KEEP).filter((s) => +now - Number(s) > ONE_TIME_DAYS * 86400_000));
    return names.filter((n) => drop.has(re.exec(n)?.[1] ?? ''));
  };
  const dir = backupDir(dataDir);
  const names = list(dir);
  const droppedRestores = new Set<string>();
  for (const re of ONE_TIME)
    for (const n of old(names, re)) {
      remove(dir, n);
      if (re === ONE_TIME[1]) droppedRestores.add(re.exec(n)![1]!);
    }
  // Schlüssel gehen mit ihrer Wiederherstellung – oder für sich nach derselben Regel, wenn es keine Kopie daneben gibt
  const keys = list(dataDir);
  const oldKeys = new Set(old(keys, OLD_KEY));
  for (const n of keys.filter((k) => oldKeys.has(k) || droppedRestores.has(OLD_KEY.exec(k)?.[1] ?? ''))) remove(dataDir, n);
  return gone;
}

/** Einmalige Kopie vor dem Anheben des Datenstands (bleibt ONE_TIME_DAYS Tage, die neuesten immer – pruneOneTimeCopies).
 *  Gibt es schon eine gleiche Kopie (Start scheiterte, systemd versucht es erneut), bekommt sie nur den neuen
 *  Zeitstempel: sonst legte jeder Neustart eine weitere Kopie an. update.sh sucht die Kopie über diesen Zeitstempel. */
export function backupBeforeMigration(dataDir: string, dbFile: string, fromVersion: number): string {
  const dir = backupDir(dataDir);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `vor-update-v${fromVersion}-${Date.now()}.json`);
  const same = readdirSync(dir).find(
    (f) => f.startsWith(`vor-update-v${fromVersion}-`) && f.endsWith('.json') && sameContent(join(dir, f), dbFile),
  );
  if (same) renameSync(join(dir, same), file);
  else copySafely(dbFile, file);
  return file;
}

function sameContent(a: string, b: string): boolean {
  try {
    return statSync(a).size === statSync(b).size && readFileSync(a).equals(readFileSync(b));
  } catch {
    return false;
  }
}

/** Erst vollständig in eine Zwischendatei, dann umbenennen: bricht das Kopieren ab (Platte voll),
 *  bleibt keine halbe Sicherung liegen, die den Tag als „schon gesichert“ markiert. */
function copySafely(from: string, to: string) {
  const tmp = `${to}.tmp`;
  try {
    copyFileSync(from, tmp);
    chmodSync(tmp, 0o600); // enthaelt Passwort-Hashes
    renameSync(tmp, to);
  } catch (e) {
    try {
      rmSync(tmp, { force: true });
    } catch {
      /* Grund steht schon in e */
    } // halbe Kopie belegt sonst Platz
    throw e;
  }
}

/** Tageskopien (Name mit Datum), neueste zuerst. Kopien mit einem Datum nach heute entstehen nur bei falsch gehender
 *  Server-Uhr: Sie kommen ans Ende – sonst gälten sie bis zu jenem Tag als „neueste“ (veralteter Stand beim
 *  Wiederherstellen, Sicherung wirkte frisch, obwohl keine neue mehr entsteht) – und werden beim Aufräumen zuerst gelöscht. */
export function newestFirst(names: string[], now = new Date()): string[] {
  const day = today(now);
  const future = (n: string) => (/\d{4}-\d{2}-\d{2}/.exec(n)?.[0] ?? '') > day;
  const sorted = [...names].sort().reverse();
  return [...sorted.filter((n) => !future(n)), ...sorted.filter(future)];
}

/** Sicherungen, neueste zuerst (Zukunftsdaten zuletzt, siehe newestFirst) */
export function listBackups(dataDir: string, now = new Date()): string[] {
  const dir = backupDir(dataDir);
  if (!existsSync(dir)) return [];
  return newestFirst(
    readdirSync(dir).filter((f) => NAME.test(f)),
    now,
  );
}

/** Zeitpunkt der neuesten täglichen Sicherung (Änderungszeit der Datei) – oder null, wenn es noch keine gibt */
export function latestBackupAt(dataDir: string): string | null {
  const f = listBackups(dataDir)[0];
  if (!f) return null;
  try {
    return statSync(join(backupDir(dataDir), f)).mtime.toISOString();
  } catch {
    return null;
  }
}

/** Neueste lesbare Sicherung (fuer eine defekte db.json) – oder null */
export function latestReadableBackup(dataDir: string, usable: (data: unknown) => void = () => {}): { file: string; data: unknown } | null {
  for (const f of listBackups(dataDir)) {
    const file = join(backupDir(dataDir), f);
    try {
      const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
      usable(data); // wirft, wenn Kompass mit dieser Sicherung nicht starten könnte (z. B. Umwandlung scheitert)
      return { file, data };
    } catch (e) {
      console.warn(`[backup] Sicherung ${f} übersprungen: ${(e as Error).message}`);
    }
  }
  return null;
}
