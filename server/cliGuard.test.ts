// Notfall-Werkzeuge als echte Prozesse: Sperre des Datenordners (server/cliGuard.ts) und Zurückspielen in einen Übungsordner.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { expect, it } from 'vitest';
import { encrypt } from './offsiteCrypto.ts';
import { seed } from './schema.ts';

const PW = 'richtig-langes-passwort';
const tmp = () => mkdtempSync(join(tmpdir(), 'kompass-cli-'));
const run = (script: string, args: string[], env: Record<string, string>, stdin = '', cwd = tmp()) =>
  new Promise<{ code: number | null; out: string; err: string }>((done) => {
    const clean = { ...process.env };
    delete clean.BACKUP_PASSWORD;
    delete clean.DATA_DIR;
    const p = execFile(
      process.execPath,
      [join(import.meta.dirname, script), ...args],
      { cwd, env: { ...clean, ...env }, timeout: 20_000 },
      (e, out, err) => done({ code: e ? ((e as { code?: number }).code ?? 1) : 0, out, err }),
    );
    p.stdin?.end(stdin);
  });
/** Datenordner, den gerade ein laufender Kompass hält (die Sperrdatei nennt einen lebenden Node-Prozess) */
const lockedDir = () => {
  const dir = tmp();
  writeFileSync(join(dir, 'db.json'), '{"bleibt":true}');
  writeFileSync(join(dir, '.lock'), String(process.pid));
  return dir;
};
const backup = async () => {
  const db = { ...seed(), members: [{ id: 'm-1', name: 'Nutzer 1', emoji: '🙂', color: '#a3c4f3' }] };
  const bundle = JSON.stringify({
    kind: 'kompass-sicherung',
    version: 1,
    db: JSON.stringify(db),
    photos: { 'm-1.jpg': Buffer.from('foto').toString('base64') },
  });
  const file = join(tmp(), 'kompass-2026-12-13.json.enc');
  writeFileSync(file, await encrypt(Buffer.from(bundle), PW));
  return file;
};

it('reset-password: Kompass läuft noch auf diesen Daten ⇒ Abbruch mit Hinweis, nichts geändert', async () => {
  const dir = lockedDir();
  const r = await run('cli.ts', ['nutzer1'], { DATA_DIR: dir });
  expect(r.code).toBe(1);
  expect(r.err).toContain('Kompass läuft schon auf diesen Daten');
  expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{"bleibt":true}');
});

it('restore: Kompass läuft noch auf diesen Daten ⇒ Abbruch, db.json bleibt', async () => {
  const dir = lockedDir();
  const r = await run('restore-cli.ts', [await backup()], { DATA_DIR: dir, BACKUP_PASSWORD: PW });
  expect(r.code).toBe(1);
  expect(r.err).toContain('Kompass läuft schon auf diesen Daten');
  expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{"bleibt":true}');
});

it('Übung: in einen eigenen Ordner zurückspielen, während Kompass weiterläuft; Passwort verdeckt abgefragt', async () => {
  lockedDir(); // der „laufende Dienst“ auf seinen eigenen Daten stört die Übung nicht
  const drill = join(tmp(), 'data-uebung');
  const r = await run('restore-cli.ts', [await backup()], { DATA_DIR: drill }, `${PW}\n`);
  expect(r.err).toBe('');
  expect(r.code).toBe(0);
  expect(r.out).toContain('1 Personen');
  expect(r.out).toContain('1 Fotos');
  expect(r.out).toContain('nicht mit diesem Ordner starten');
  expect(JSON.parse(readFileSync(join(drill, 'db.json'), 'utf8')).members[0].name).toBe('Nutzer 1');
  expect(readFileSync(join(drill, 'photos', 'm-1.jpg'), 'utf8')).toBe('foto');
  expect(existsSync(join(drill, '.lock'))).toBe(false); // Sperre wieder frei
});

it('falsches Passwort ⇒ klare Meldung, Ordner bleibt leer', async () => {
  const drill = join(tmp(), 'data-uebung');
  mkdirSync(drill);
  const r = await run('restore-cli.ts', [await backup()], { DATA_DIR: drill }, 'falsch-falsch-falsch\n');
  expect(r.code).toBe(1);
  expect(r.err).toContain('Falsches Passwort');
  expect(existsSync(join(drill, 'db.json'))).toBe(false);
  expect(existsSync(join(drill, '.lock'))).toBe(false);
});

it('reset-password: Ordner ohne Kompass-Daten (falsches DATA_DIR) ⇒ Abbruch statt leerer neuer Datenbank', async () => {
  const dir = tmp();
  const r = await run('cli.ts', ['nutzer1'], { DATA_DIR: dir });
  expect(r.code).toBe(1);
  expect(r.err).toContain('Keine Kompass-Daten');
  expect(existsSync(join(dir, 'db.json'))).toBe(false);
});

it('Zurückspielen in den Ordner des Dienstes (DATA_DIR beim Aufruf = DATA_DIR aus .env): kein „Übung“ und kein rm -rf', async () => {
  const home = tmp();
  const live = join(tmp(), 'daten');
  writeFileSync(join(home, '.env'), `DATA_DIR=${live}\n`);
  const r = await run('restore-cli.ts', [await backup()], { DATA_DIR: live }, `${PW}\n`, home);
  expect(r.code).toBe(0);
  expect(r.out).not.toContain('rm -rf');
  expect(r.out).toContain('bash scripts/service.sh start');
  // Gegenprobe: anderer Ordner neben demselben Dienst ⇒ Übung mit Aufräum-Hinweis für genau diesen Ordner
  const drill = join(tmp(), 'uebung');
  const d = await run('restore-cli.ts', [await backup()], { DATA_DIR: drill }, `${PW}\n`, home);
  expect(d.out).toContain(`rm -rf "${drill}"`);
});

it('serviceDataDir/sameDir: .env entscheidet, nicht der Aufruf; Verweise zählen als derselbe Ordner', async () => {
  const { serviceDataDir, sameDir } = await import('./cliGuard.ts');
  const home = tmp();
  expect(serviceDataDir(join(home, 'fehlt.env'))).toBe(join(process.cwd(), 'data'));
  writeFileSync(join(home, '.env'), 'PORT=1\nDATA_DIR=/srv/kompass-daten\n');
  expect(serviceDataDir(join(home, '.env'))).toBe('/srv/kompass-daten');
  const real = tmp();
  symlinkSync(real, join(home, 'link'));
  expect(sameDir(join(home, 'link'), real)).toBe(true);
  expect(sameDir(join(home, 'link/'), join(real, '..', basename(real)))).toBe(true);
  expect(sameDir(real, tmp())).toBe(false);
});
