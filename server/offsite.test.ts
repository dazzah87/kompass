// Sicherung am zweiten Ort (verschlüsselt) und Zurückspielen – inkl. vollständigem Rückspiel-Test.
import { createCipheriv, randomBytes, scryptSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backupProblem } from '../shared/problems.ts';
import { cancelRefresh, decrypt, encrypt, KDF, KEEP_OFFSITE, offsiteBackup, offsiteSettled, offsiteStatus, REFRESH_MS } from './offsite.ts';
import { unpack } from './bundle.ts';
import { restoreBackup } from './restore.ts';
import { seed } from './schema.ts';
import { DB_VERSION, flush, getDb, initStore } from './store.ts';
import { today } from './config.ts';

const PW = 'richtig-langes-passwort';
const tmp = (p: string) => mkdtempSync(join(tmpdir(), `pk-${p}-`));
let target = '';
beforeEach(() => {
  target = tmp('icloud');
  process.env.BACKUP_DIR = target;
  process.env.BACKUP_PASSWORD = PW;
});
afterEach(() => {
  delete process.env.BACKUP_DIR;
  delete process.env.BACKUP_PASSWORD;
});

/** So hat Kompass bis 0.2 verschlüsselt: KOMPASS1, feste Werte N=2^15 */
function encryptV1(plain: Buffer, password: string) {
  const salt = randomBytes(16),
    iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', scryptSync(password, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([Buffer.from('KOMPASS1'), salt, iv, c.getAuthTag(), body]);
}

describe('Verschlüsselung', () => {
  it('neu mit OWASP-Werten (N=2^17) im Kopf; alte Sicherungen (KOMPASS1) bleiben lesbar', async () => {
    const blob = await encrypt(Buffer.from('neu'), PW, KDF);
    expect([...blob.subarray(0, 11)]).toEqual([...Buffer.from('KOMPASS2'), 17, 8, 1]);
    expect(KDF).toEqual({ N: 2 ** 17, r: 8, p: 1 });
    expect(decrypt(blob, PW).toString()).toBe('neu');
    expect(decrypt(encryptV1(Buffer.from('alt'), PW), PW).toString()).toBe('alt');
    expect(() => decrypt(encryptV1(Buffer.from('alt'), PW), 'falsches-passwort-123')).toThrow('Falsches Passwort');
  });

  it('Kopf geschützt: geänderte Werte ⇒ abgelehnt; unsinnig große Werte gar nicht erst berechnet', async () => {
    const blob = await encrypt(Buffer.from('x'), PW, { N: 2 ** 12, r: 8, p: 1 });
    expect(decrypt(blob, PW).toString()).toBe('x');
    const p2 = Buffer.from(blob);
    p2[10] = 2; // p=2: anderer Schlüssel, und der Kopf ist im Prüfwert
    expect(() => decrypt(p2, PW)).toThrow('beschädigte Datei');
    const huge = Buffer.from(blob);
    huge[8] = 30;
    expect(() => decrypt(huge, PW)).toThrow('Unbekannte Schlüssel-Einstellungen');
  });

  it('hin und zurück; falsches Passwort und fremde Dateien klar abgelehnt', async () => {
    const blob = await encrypt(Buffer.from('{"familie":"Nutzer 1"}'), PW);
    expect(blob.includes(Buffer.from('Nutzer 1'))).toBe(false);
    expect(decrypt(blob, PW).toString()).toBe('{"familie":"Nutzer 1"}');
    expect(() => decrypt(blob, 'falsches-passwort-123')).toThrow('Falsches Passwort');
    const broken = Buffer.from(blob);
    broken.writeUInt8(broken.readUInt8(broken.length - 1) ^ 1, broken.length - 1);
    expect(() => decrypt(broken, PW)).toThrow('beschädigte Datei');
    expect(() => decrypt(Buffer.from('{"x":1}'), PW)).toThrow('keine verschlüsselte Kompass-Sicherung');
  });
});

describe('tägliche Sicherung am zweiten Ort', () => {
  const db = () => {
    const d = tmp('data');
    const f = join(d, 'db.json');
    writeFileSync(f, JSON.stringify(seed()));
    return f;
  };
  it('je Tag eine Datei, höchstens stündlich aufgefrischt, verschlüsselt; die letzten 30 bleiben', async () => {
    const f = db();
    const first = (await offsiteBackup(f))!;
    expect(first).toMatch(/kompass-\d{4}-\d{2}-\d{2}\.json\.enc$/);
    expect(await offsiteBackup(f)).toBeNull(); // gleich danach: nein
    const hoursAgo = new Date(Date.now() - 2 * 3600_000);
    utimesSync(first, hoursAgo, hoursAgo);
    expect(await offsiteBackup(f)).toBe(first); // nach über einer Stunde: dieselbe Tagesdatei aufgefrischt
    const file = join(target, readdirSync(target)[0] ?? '');
    expect(readFileSync(file).subarray(0, 8).toString()).toBe('KOMPASS2');
    // Gruppe darf lesen (Abholen von einem anderen Rechner), auch unter der strengen UMask des Dienstes
    const mask = process.umask(0o077);
    try {
      utimesSync(first, hoursAgo, hoursAgo);
      await offsiteBackup(f);
    } finally {
      process.umask(mask);
    }
    expect(statSync(file).mode & 0o777).toBe(0o640);
    for (let d = 1; d <= 40; d++) await offsiteBackup(f, new Date(2027, 0, d, 12));
    expect(readdirSync(target)).toHaveLength(KEEP_OFFSITE);
    expect(offsiteStatus()).toMatchObject({ configured: true, lastError: null });
  });
  it('alte Kopie lässt sich nicht löschen: neue Sicherung zählt trotzdem als geklappt', async () => {
    const f = db();
    for (let d = 1; d <= KEEP_OFFSITE; d++) writeFileSync(join(target, `kompass-2026-01-${String(d).padStart(2, '0')}.json.enc`), 'alt');
    rmSync(join(target, 'kompass-2026-01-01.json.enc'));
    mkdirSync(join(target, 'kompass-2026-01-01.json.enc')); // Ordner statt Datei ⇒ Löschen scheitert
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await offsiteBackup(f, new Date(2027, 0, 1, 12))).toMatch(/kompass-2027-01-01/);
    expect(offsiteStatus().lastError).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
  it('fehlender Ordner (USB-Stick ab) und zu kurzes Passwort fallen auf – Speichern selbst klappt weiter', async () => {
    const f = db();
    process.env.BACKUP_DIR = join(target, 'gibts-nicht');
    expect(await offsiteBackup(f)).toBeNull();
    expect(offsiteStatus().lastError).toMatch(/Ordner für die Sicherung fehlt/);
    expect(existsSync(join(target, 'gibts-nicht'))).toBe(false); // nicht stillschweigend angelegt
    process.env.BACKUP_DIR = target;
    process.env.BACKUP_PASSWORD = 'kurz';
    await offsiteBackup(f);
    expect(offsiteStatus().lastError).toMatch(/mind|kürzer als 12/);
    const p = backupProblem(offsiteStatus());
    expect(p).toMatchObject({ id: 'backup', action: 'data' });
  });
  it('Schreiben bricht ab (z. B. Strom weg): die bisherige Tageskopie bleibt heil', async () => {
    const f = db();
    const file = (await offsiteBackup(f))!;
    const before = readFileSync(file);
    const hoursAgo = new Date(Date.now() - 2 * 3600_000);
    utimesSync(file, hoursAgo, hoursAgo);
    mkdirSync(`${file}.tmp`); // Zwischendatei nicht schreibbar ⇒ Schreiben scheitert mittendrin
    expect(await offsiteBackup(f)).toBeNull();
    expect(offsiteStatus().lastError).toBeTruthy();
    expect(readFileSync(file).equals(before)).toBe(true);
    rmSync(`${file}.tmp`, { recursive: true });
    expect(await offsiteBackup(f)).toBe(file); // danach klappt es wieder, ohne Reste
    expect(readdirSync(target).filter((n) => n.endsWith('.tmp'))).toEqual([]);
  });
  it('Umbenennen scheitert ⇒ keine halbe Zwischendatei bleibt liegen', async () => {
    const f = db();
    const file = join(target, `kompass-${today(new Date())}.json.enc`);
    mkdirSync(join(file, 'belegt'), { recursive: true }); // Ziel ist ein voller Ordner ⇒ rename scheitert
    const hoursAgo = new Date(Date.now() - 2 * 3600_000);
    utimesSync(file, hoursAgo, hoursAgo);
    expect(await offsiteBackup(f)).toBeNull();
    expect(offsiteStatus().lastError).toBeTruthy();
    expect(readdirSync(target).filter((n) => n.endsWith('.tmp'))).toEqual([]);
    rmSync(file, { recursive: true });
  });
  it('Ordner unlesbar (Datei statt Ordner) ⇒ Status meldet den Fehler, statt selbst zu scheitern', () => {
    const file = join(target, 'keine-mappe');
    writeFileSync(file, 'x');
    process.env.BACKUP_DIR = file;
    expect(offsiteStatus()).toMatchObject({ configured: true, lastOkAt: null, lastError: expect.stringMatching(/nicht lesbar/) });
    expect(backupProblem(offsiteStatus())).toMatchObject({ id: 'backup' });
    // Speicherfehler hat Vorrang und bleibt sichtbar
    expect(backupProblem({ ...offsiteStatus(), saveError: 'Platte voll' })).toMatchObject({ id: 'save' });
  });
  it('nicht eingerichtet ⇒ nichts, kein Hinweis', async () => {
    delete process.env.BACKUP_DIR;
    expect(await offsiteBackup(db())).toBeNull();
    expect(offsiteStatus().configured).toBe(false);
    expect(backupProblem(offsiteStatus())).toBeNull();
  });
});

describe('Hinweis', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  it('erst wenn 2 Tage keine neue Sicherung kam oder ein Fehler auftrat', async () => {
    const ok = { configured: true, dir: '/x', lastOkAt: '2026-12-03T12:00:00Z', lastError: null };
    expect(backupProblem(ok, now)).toBeNull();
    expect(backupProblem({ ...ok, lastOkAt: '2026-12-01T12:00:00Z' }, now)?.detail).toMatch(/Seit 2 Tagen/);
    expect(backupProblem({ ...ok, lastOkAt: null }, now)).not.toBeNull();
    expect(backupProblem({ ...ok, lastError: 'Ordner fehlt' }, now)?.detail).toBe('Ordner fehlt');
  });
});

describe('Nachholen', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  it('Änderung kurz nach der letzten Kopie landet nach Ablauf der Stunde am zweiten Ort', async () => {
    await offsiteSettled();
    cancelRefresh(); // nichts aus vorigen Tests
    const f = join(tmp('daten'), 'db.json');
    writeFileSync(f, '{"stand":1}');
    const file = (await offsiteBackup(f))!;
    const before = new Date(Date.now() - REFRESH_MS + 60_000); // vor 59 Minuten
    utimesSync(file, before, before);
    writeFileSync(f, '{"stand":2}');
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'], now: Date.now() });
    expect(await offsiteBackup(f)).toBeNull(); // noch frisch ⇒ jetzt nicht
    await vi.advanceTimersByTimeAsync(62_000);
    await offsiteSettled();
    expect(unpack(decrypt(readFileSync(file), PW).toString()).db).toBe('{"stand":2}');
  });
});

describe('Rückspiel-Test: Sicherung lässt sich wirklich zurückspielen', () => {
  it('sichern → auf „neuem Mac“ zurückspielen → Kompass lädt dieselben Daten', async () => {
    const home = tmp('alt');
    initStore(home);
    getDb().members.push({ id: 'm-x', name: 'Nutzer 7', emoji: '🙂', color: '#a3c4f3' } as never);
    getDb().events.push({
      id: 'e-x',
      title: 'Zahnarzt',
      start: '2026-12-07T10:00:00.000Z',
      end: '2026-12-07T11:00:00.000Z',
      allDay: false,
      memberIds: ['m-x'],
    } as never);
    const photo = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]); // JPEG-Anfang
    mkdirSync(join(home, 'photos'));
    writeFileSync(join(home, 'photos', 'm-x.jpg'), photo);
    await offsiteSettled(); // Sicherung beim Start abwarten
    for (const f of readdirSync(target)) rmSync(join(target, f)); // wie „über eine Stunde später“
    flush(); // speichert ⇒ zweite Sicherung mit aktuellem Stand (im Hintergrund)
    await offsiteSettled();
    const enc = readdirSync(target).find((f) => f.endsWith('.enc'))!;
    const fresh = tmp('neu');
    const probe = restoreBackup(join(target, enc), fresh, PW, { probe: true });
    expect(probe).toMatchObject({ photos: 1 });
    expect(readdirSync(fresh)).toEqual([]); // Probelauf schreibt nichts
    const r = restoreBackup(join(target, enc), fresh, PW);
    expect(r.savedCurrentAs).toBeNull();
    expect(readFileSync(join(fresh, 'photos', 'm-x.jpg')).equals(photo)).toBe(true); // Fotos sind mit zurück
    initStore(fresh);
    expect(getDb().members.map((m) => m.name)).toContain('Nutzer 7');
    expect(getDb().events.map((e) => e.title)).toContain('Zahnarzt');
  });
  it('Sicherung mit Fotos: bisherige Fotos werden beiseitegelegt, kein altes Foto bleibt daneben liegen', async () => {
    const dir = tmp('daten');
    initStore(dir);
    flush();
    mkdirSync(join(dir, 'photos'));
    writeFileSync(join(dir, 'photos', 'm-x.png'), 'altes-png');
    const backup = join(tmp('quelle'), 'kompass-2026-12-05.json.enc');
    const bundle = JSON.stringify({
      kind: 'kompass-sicherung',
      version: 1,
      db: JSON.stringify(seed()),
      photos: { 'm-x.jpg': Buffer.from('neues-jpg').toString('base64') },
    });
    writeFileSync(backup, await encrypt(Buffer.from(bundle), PW));
    const r = restoreBackup(backup, dir, PW);
    expect(readdirSync(join(dir, 'photos'))).toEqual(['m-x.jpg']);
    expect(readFileSync(join(r.savedPhotosAs!, 'm-x.png'), 'utf8')).toBe('altes-png');
  });
  it('alter Datenstand wird beim Laden angehoben; bisheriger Stand wird vorher beiseitegelegt', async () => {
    const dir = tmp('daten');
    initStore(dir);
    flush();
    const old = join(tmp('quelle'), 'db-2026-01-01.json');
    writeFileSync(old, JSON.stringify({ ...seed(), version: 12 }));
    const r = restoreBackup(old, dir);
    expect(r.version).toBeGreaterThan(12);
    expect(existsSync(r.savedCurrentAs!)).toBe(true);
  });
  it('falsches Passwort oder fremde Datei ⇒ nichts überschrieben', async () => {
    const dir = tmp('daten');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'db.json'), '{"bleibt":true}');
    writeFileSync(join(target, 'kompass-2026-12-04.json.enc'), await encrypt(Buffer.from(JSON.stringify(seed())), PW));
    expect(() => restoreBackup(join(target, 'kompass-2026-12-04.json.enc'), dir, 'falsch-falsch-falsch')).toThrow('Falsches Passwort');
    const junk = join(target, 'quatsch.json');
    writeFileSync(junk, '{"x":1}');
    expect(() => restoreBackup(junk, dir)).toThrow('keine gültige Kompass-Datei');
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{"bleibt":true}');
  });
  it('Sicherung aus einer neueren Kompass-Version ⇒ abgelehnt, nichts überschrieben', () => {
    const dir = tmp('daten');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'db.json'), '{"bleibt":true}');
    const newer = join(tmp('quelle'), 'db-2027-01-01.json');
    writeFileSync(newer, JSON.stringify({ ...seed(), version: DB_VERSION + 1 }));
    expect(() => restoreBackup(newer, dir)).toThrow(/neueren Kompass-Version/);
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{"bleibt":true}');
  });
});
