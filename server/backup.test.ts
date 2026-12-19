import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { backupDir, dailyBackup, KEEP_BACKUPS, latestReadableBackup, listBackups } from './backup';
import { createApp } from './app';
import { DB_VERSION, flush, getDb, initStore, restoredStatus, RETRY_SAVE_MS, SAVE_ERROR_REPEAT_MS, save, saveStatus, seed } from './store';
import { writeAtomic } from './writeAtomic.ts';

const tmp = () => mkdtempSync(join(tmpdir(), 'kompass-backup-'));

describe('automatische Sicherungen', () => {
  it('sichert einmal pro Tag, nur für den Besitzer lesbar, und behält die neuesten 14', () => {
    const dir = tmp();
    const db = join(dir, 'db.json');
    writeFileSync(db, '{}', { mode: 0o600 });
    expect(dailyBackup(dir, db, new Date('2026-12-01T10:00:00'))).toMatch(/db-2026-12-01\.json$/);
    expect(dailyBackup(dir, db, new Date('2026-12-01T18:00:00'))).toBeNull(); // gleicher Tag
    expect(statSync(join(backupDir(dir), 'db-2026-12-01.json')).mode & 0o777).toBe(0o600);
    for (let d = 2; d <= 20; d++) dailyBackup(dir, db, new Date(`2026-12-${String(d).padStart(2, '0')}T10:00:00`));
    const list = listBackups(dir, new Date('2026-12-20T12:00:00'));
    expect(list).toHaveLength(KEEP_BACKUPS);
    expect(list[0]).toBe('db-2026-12-20.json');
    expect(list.at(-1)).toBe('db-2026-12-07.json');
  });

  it('Kopie mit Zukunftsdatum (Server-Uhr ging falsch) gilt nicht als neueste und wird zuerst aufgeräumt', () => {
    const dir = tmp();
    const db = join(dir, 'db.json');
    writeFileSync(db, '{"v":"heute"}', { mode: 0o600 });
    mkdirSync(backupDir(dir), { recursive: true });
    writeFileSync(join(backupDir(dir), 'db-2099-01-01.json'), '{"v":"zukunft"}');
    for (let d = 1; d <= 5; d++) writeFileSync(join(backupDir(dir), `db-2026-12-0${d}.json`), `{"v":${d}}`);
    const now = new Date('2026-12-05T12:00:00');
    expect(listBackups(dir, now)[0]).toBe('db-2026-12-05.json');
    expect(listBackups(dir, now).at(-1)).toBe('db-2099-01-01.json');
    expect(latestReadableBackup(dir)?.data).toEqual({ v: 5 });
    for (let d = 6; d <= 19; d++) dailyBackup(dir, db, new Date(`2026-12-${String(d).padStart(2, '0')}T10:00:00`));
    expect(existsSync(join(backupDir(dir), 'db-2099-01-01.json'))).toBe(false); // weg, die echten 14 bleiben
    expect(listBackups(dir, new Date('2026-12-19T12:00:00'))).toHaveLength(KEEP_BACKUPS);
  });

  it('alte Sicherung lässt sich nicht löschen: neue Sicherung zählt trotzdem als gelungen (kein Fehlalarm)', () => {
    const dir = tmp();
    const db = join(dir, 'db.json');
    writeFileSync(db, '{}', { mode: 0o600 });
    mkdirSync(join(backupDir(dir), 'db-2026-11-01.json'), { recursive: true }); // Ordner statt Datei ⇒ unlink scheitert
    for (let d = 2; d <= 15; d++) writeFileSync(join(backupDir(dir), `db-2026-11-${String(d).padStart(2, '0')}.json`), '{}');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(dailyBackup(dir, db, new Date('2026-12-01T10:00:00'))).toMatch(/db-2026-12-01\.json$/);
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/db-2026-11-01\.json ließ sich nicht löschen/));
      expect(existsSync(join(backupDir(dir), 'db-2026-11-02.json'))).toBe(false); // die übrigen werden weiter aufgeräumt
    } finally {
      warn.mockRestore();
    }
  });

  it('defekte db.json: letzte lesbare Sicherung wird wiederhergestellt', () => {
    const dir = tmp();
    mkdirSync(backupDir(dir), { recursive: true });
    writeFileSync(
      join(backupDir(dir), 'db-2026-12-02.json'),
      JSON.stringify({ ...seed(), settings: { ...seed().settings, familyName: 'Familie Nutzer 1' } }),
    );
    writeFileSync(join(backupDir(dir), 'db-2026-12-03.json'), '{ kaputt'); // neueste, aber unlesbar
    writeFileSync(join(dir, 'db.json'), '{ ebenfalls kaputt');
    initStore(dir);
    expect(getDb().settings.familyName).toBe('Familie Nutzer 1');
    expect(readdirSync(dir).some((f) => f.startsWith('db.json.broken-'))).toBe(true);
    expect(restoredStatus()).toBe('db-2026-12-02.json'); // Hinweis in den Einstellungen
  });

  it('defekte db.json, Sicherung aus neuerer Version: Start verweigert, Datei bleibt liegen (kein leerer Neustart)', () => {
    const dir = tmp();
    mkdirSync(backupDir(dir), { recursive: true });
    writeFileSync(join(backupDir(dir), 'db-2026-12-02.json'), JSON.stringify({ ...seed(), version: DB_VERSION + 1 }));
    writeFileSync(join(dir, 'db.json'), '{ kaputt');
    expect(() => initStore(dir)).toThrow(/neueren Kompass-Version/);
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{ kaputt');
    expect(() => initStore(dir)).toThrow(/neueren Kompass-Version/); // auch beim nächsten Start keine leere Familie
  });

  it('defekte db.json, neueste Sicherung lässt sich nicht umwandeln: ältere wird genommen, nie eine leere Familie', () => {
    const dir = tmp();
    mkdirSync(backupDir(dir), { recursive: true });
    writeFileSync(
      join(backupDir(dir), 'db-2026-12-02.json'),
      JSON.stringify({ ...seed(), settings: { ...seed().settings, familyName: 'Familie Nutzer 1' } }),
    );
    writeFileSync(join(backupDir(dir), 'db-2026-12-03.json'), JSON.stringify({ version: 30 })); // lesbar, aber Umwandlung wirft
    writeFileSync(join(dir, 'db.json'), '{ kaputt');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    initStore(dir);
    expect(getDb().settings.familyName).toBe('Familie Nutzer 1');
    expect(restoredStatus()).toBe('db-2026-12-02.json');
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/db-2026-12-03\.json übersprungen/));
    vi.restoreAllMocks();
  });

  it('defekte db.json, keine Sicherung lässt sich umwandeln: Start verweigert, db.json bleibt liegen', () => {
    const dir = tmp();
    mkdirSync(backupDir(dir), { recursive: true });
    writeFileSync(join(backupDir(dir), 'db-2026-12-03.json'), JSON.stringify({ version: 30 }));
    writeFileSync(join(dir, 'db.json'), '{ kaputt');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(() => initStore(dir)).toThrow(/keine lesbare Sicherung/);
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{ kaputt'); // nicht beiseitegelegt ⇒ nächster Start nicht leer
    expect(() => initStore(dir)).toThrow(/keine lesbare Sicherung/);
    vi.restoreAllMocks();
  });

  it('Tageskopie hält den Stand VOR der ersten Änderung des Tages fest', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T10:00:00'));
    const dir = tmp();
    writeFileSync(join(dir, 'db.json'), JSON.stringify({ ...seed(), settings: { ...seed().settings, familyName: 'Vorher' } }));
    initStore(dir);
    vi.setSystemTime(new Date('2026-12-02T07:00:00'));
    getDb().settings.familyName = 'Versehentlich geändert';
    flush();
    expect(JSON.parse(readFileSync(join(backupDir(dir), 'db-2026-12-02.json'), 'utf8')).settings.familyName).toBe('Vorher');
    vi.useRealTimers();
  });

  it('defekte db.json ohne lesbare Sicherung: Start verweigert statt leerer Familie', () => {
    const dir = tmp();
    writeFileSync(join(dir, 'db.json'), '{ kaputt');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => initStore(dir)).toThrow(/keine lesbare Sicherung/);
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{ kaputt'); // liegt unverändert da
    expect(() => initStore(dir)).toThrow(/keine lesbare Sicherung/); // auch beim nächsten Start (launchd) keine leere Familie
  });

  it('abgebrochene Tagessicherung hinterlässt keine halbe Datei', () => {
    const dir = tmp();
    const db = join(dir, 'db.json');
    writeFileSync(db, '{}');
    mkdirSync(join(backupDir(dir), 'db-2026-12-01.json.tmp'), { recursive: true }); // Zwischendatei nicht schreibbar
    expect(() => dailyBackup(dir, db, new Date('2026-12-01T10:00:00'))).toThrow();
    expect(existsSync(join(backupDir(dir), 'db-2026-12-01.json'))).toBe(false); // nächster Versuch sichert neu
  });

  it('Daten aus einer neueren Version: Start wird verweigert, Datei bleibt unangetastet', () => {
    const dir = tmp();
    const content = JSON.stringify({ ...seed(), version: DB_VERSION + 1 });
    writeFileSync(join(dir, 'db.json'), content);
    expect(() => initStore(dir)).toThrow(/neueren Kompass-Version/);
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe(content);
    expect(readdirSync(dir).some((f) => f.includes('broken'))).toBe(false);
  });

  it('vor einem Update des Datenstands wird eine Kopie abgelegt', () => {
    const dir = tmp();
    writeFileSync(join(dir, 'db.json'), JSON.stringify({ ...seed(), version: DB_VERSION - 1, holidayCache: null }));
    initStore(dir);
    expect(getDb().version).toBe(DB_VERSION);
    expect(readdirSync(backupDir(dir)).some((f) => f.startsWith(`vor-update-v${DB_VERSION - 1}-`))).toBe(true);
    expect(existsSync(join(dir, 'db.json'))).toBe(true);
  });

  it('Sicherung schlägt beim Start fehl: die heile db.json bleibt in Gebrauch und wird nicht beiseitegelegt', () => {
    const dir = tmp();
    writeFileSync(join(dir, 'db.json'), JSON.stringify({ ...seed(), settings: { ...seed().settings, familyName: 'Familie Nutzer 1' } }));
    writeFileSync(backupDir(dir), 'kein Ordner'); // backups/ ist eine Datei ⇒ Sichern wirft
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    initStore(dir);
    expect(getDb().settings.familyName).toBe('Familie Nutzer 1');
    expect(readdirSync(dir).some((f) => f.includes('broken'))).toBe(false);
    expect(err).toHaveBeenCalledWith('Tägliche Sicherung fehlgeschlagen:', expect.anything());
  });
});

describe('Speichern mit Fehler', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('beendet den Dienst nicht, meldet den Fehler und speichert beim nächsten Versuch', async () => {
    const dir = tmp();
    initStore(dir);
    const file = join(dir, 'db.json');
    rmSync(file);
    mkdirSync(join(file, 'blockiert'), { recursive: true }); // db.json ist ein Ordner ⇒ Umbenennen scheitert
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.useFakeTimers();
    getDb().settings.familyName = 'Familie Nutzer 2';
    expect(flush()).toBe(false); // beim Beenden: Fehlercode statt still „ok“
    expect(saveStatus()).toBeTruthy();
    expect((await createApp().request('/api/health')).status).toBe(503); // Dienst-Prüfung sieht den Fehler
    rmSync(file, { recursive: true }); // Ursache behoben
    save();
    vi.advanceTimersByTime(RETRY_SAVE_MS);
    expect(saveStatus()).toBeNull();
    expect((await createApp().request('/api/health')).status).toBe(200);
    expect(JSON.parse(readFileSync(file, 'utf8')).settings.familyName).toBe('Familie Nutzer 2');
  });
  it('Fehler steht einmal im Protokoll (nicht alle 30 s), keine Zwischendatei bleibt liegen, Erholung wird gemeldet', () => {
    const dir = tmp();
    initStore(dir);
    const file = join(dir, 'db.json');
    rmSync(file);
    mkdirSync(join(file, 'blockiert'), { recursive: true });
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.useFakeTimers();
    save();
    // Speicherfehler zählen (die Tagessicherung davor scheitert hier auch – mit eigener, ebenfalls einmaliger Zeile)
    const saveErrors = () => err.mock.calls.filter(([m]) => String(m).startsWith('Speichern von db.json')).length;
    vi.advanceTimersByTime(300 + 3 * RETRY_SAVE_MS); // erster Versuch + drei Wiederholungen
    expect(saveErrors()).toBe(1);
    expect(err.mock.calls.filter(([m]) => m === 'Tägliche Sicherung fehlgeschlagen:').length).toBe(1);
    expect(existsSync(`${file}.tmp`)).toBe(false); // belegt auf voller Platte sonst Platz
    vi.advanceTimersByTime(SAVE_ERROR_REPEAT_MS); // hält es an, steht es stündlich wieder drin
    expect(saveErrors()).toBe(2);
    rmSync(file, { recursive: true });
    vi.advanceTimersByTime(RETRY_SAVE_MS);
    expect(saveStatus()).toBeNull();
    expect(log).toHaveBeenCalledWith('Speichern von db.json klappt wieder.');
  });
  it('schreibt die Datei vollständig (auch groß und mit Umlauten) und lässt keine Zwischendatei liegen', () => {
    const file = join(tmp(), 'db.json');
    const text = JSON.stringify({ x: 'Größe äöü ß 🙂'.repeat(200_000) });
    writeAtomic(file, text);
    expect(readFileSync(file, 'utf8')).toBe(text);
    expect(existsSync(`${file}.tmp`)).toBe(false);
  });
});
