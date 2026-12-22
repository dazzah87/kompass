// npm run update: läuft die neue Version nicht, geht es automatisch zur vorherigen zurück.
// Aufbau (Git-Kopie, nachgestelltes npm/curl/Dienst): scripts/updateFixture.ts
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { git, setupUpdate } from './updateFixture.ts';

let root = '';
let work = '';
let publish: (flag?: string) => void;
let update: (uid?: string, timeout?: number, dataOwner?: string, extra?: Record<string, string>) => { code: number | null; out: string };

beforeEach(() => {
  ({ root, work, publish, update } = setupUpdate());
});

describe('npm run update', () => {
  it('als root: Installieren und Bauen als eigener Nutzer ohne Rechte, ohne Installationsskripte; als normaler Nutzer wie gewohnt', () => {
    publish();
    expect(update('0').code).toBe(0);
    const read = (f: string) => {
      try {
        return execFileSync('cat', [join(root, f)], { encoding: 'utf8' })
          .split('\n')
          .filter(Boolean);
      } catch {
        return [];
      }
    };
    const calls = () => read('npm-calls').filter((l) => l.startsWith('ci'));
    expect(calls()).toEqual(['ci --no-fund --no-audit --ignore-scripts']);
    expect(read('build-as')).toEqual([
      'kompass-bau-test npm ci --no-fund --no-audit --ignore-scripts',
      'kompass-bau-test npm run build:ui -- --logLevel warn',
    ]);
    expect(read('system-calls')).toEqual(
      expect.arrayContaining([
        `chown kompass-bau-test: ${join(root, 'bau')}`,
        'chown kompass-bau-test: node_modules',
        'chown kompass-bau-test: dist',
      ]),
    );
    publish();
    expect(update().code).toBe(0);
    expect(calls()[1]).toBe('ci --no-fund --no-audit');
    expect(read('build-as')).toHaveLength(2); // als normaler Nutzer kein Nutzerwechsel
  });

  it('über npm gestartet: Programme aus node_modules/.bin kommen nicht zum Zug (sonst liefe ein fremdes git als root)', () => {
    publish();
    const bin = join(work, 'node_modules', '.bin');
    mkdirSync(bin, { recursive: true });
    for (const cmd of ['git', 'curl', 'mkdir']) {
      writeFileSync(join(bin, cmd), `#!/bin/sh\ntouch "${join(root, 'fremd')}"\nexit 1\n`, { mode: 0o755 });
    }
    const r = update('0', undefined, undefined, { PATH: `${bin}:${join(root, 'bin')}:${process.env.PATH}` });
    expect(r.code, r.out).toBe(0);
    expect(existsSync(join(root, 'fremd'))).toBe(false);
  });

  it('am Terminal (Linux): läuft in eigener Sitzung; reißt die Verbindung ab, wird das Update trotzdem fertig', async () => {
    if (spawnSync('setsid', ['--help'], { encoding: 'utf8' }).stdout?.includes('--wait') !== true) return; // ohne setsid (Mac): wie bisher
    publish();
    const ok = update('1000', undefined, undefined, { KOMPASS_TEST_DETACH: '1' });
    expect(ok.code).toBe(0);
    expect(ok.out).toMatch(/unabhängig von dieser Verbindung/);
    expect(ok.out).toMatch(/Kompass läuft/); // Protokoll wird mitgelesen
    publish('CI_HANGS'); // Installieren braucht 2 s – genug Zeit, die Sitzung vorher zu beenden
    const cut = update('1000', 500, undefined, { KOMPASS_TEST_DETACH: '1' }); // „SSH weg“: die Sitzung endet mitten im Update
    expect(cut.code).toBeNull();
    const log = join(work, '.update', 'letztes-update.log');
    const read = () => (existsSync(log) ? execFileSync('cat', [log], { encoding: 'utf8' }) : '');
    for (let i = 0; i < 100 && !/Kompass läuft auf/.test(read()); i++) await new Promise((r) => setTimeout(r, 100));
    expect(read()).toMatch(/Kompass läuft auf/);
  });

  it('Version ohne scripts/build.sh (z. B. beim Zurückkehren zu einer älteren) ⇒ baut wie früher', () => {
    execFileSync('git', ['rm', '-q', 'scripts/build.sh'], { cwd: join(root, 'dev') });
    publish();
    const r = update('0');
    expect(r.code, r.out).toBe(0);
    const npm = execFileSync('cat', [join(root, 'npm-calls')], { encoding: 'utf8' });
    expect(npm).toContain('ci --no-fund --no-audit --ignore-scripts');
    expect(npm).toContain('run build:ui');
    expect(existsSync(join(root, 'build-as'))).toBe(false);
  });

  it('Vorlesestimme lässt sich nicht einrichten ⇒ Update trotzdem erfolgreich (Kompass liest mit der Gerätestimme)', () => {
    const dev = join(root, 'dev');
    writeFileSync(join(dev, 'scripts', 'piper.sh'), 'echo "Piper-Versuch"; exit 1\n');
    publish();
    const r = update();
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('Piper-Versuch');
    expect(r.out).toContain('Gerätestimme');
    expect(r.out).toContain('✔ Kompass läuft');
  });

  it('neue Version läuft ⇒ bleibt', () => {
    publish();
    const before = git(work, 'rev-parse', 'HEAD');
    const r = update();
    expect(r.code, r.out).toBe(0);
    expect(git(work, 'rev-parse', 'HEAD')).not.toBe(before);
    expect(r.out).toContain('✔ Kompass läuft');
  });

  it('Bauen scheitert ⇒ zurück zur vorherigen Version, die wieder läuft (Code 2); Familiendaten unberührt', () => {
    const before = git(work, 'rev-parse', 'HEAD');
    publish('BUILD_FAILS');
    const r = update();
    expect(r.code, r.out).toBe(2);
    expect(git(work, 'rev-parse', 'HEAD')).toBe(before);
    expect(r.out).toContain('zurück zu');
    expect(r.out).toContain('Alte Version');
    expect(execFileSync('cat', [join(work, 'data', 'db.json')], { encoding: 'utf8' })).toBe('{"familie":true}');
  });

  it('Bauen scheitert auch für die alte Version ⇒ Rückweg nimmt die schon gebaute Oberfläche, baut nicht neu', () => {
    mkdirSync(join(work, 'dist'));
    writeFileSync(join(work, 'dist', 'index.html'), 'alt');
    writeFileSync(join(root, 'BUILD_ALWAYS_FAILS'), 'x');
    publish();
    const r = update();
    expect(r.code, r.out).toBe(2);
    expect(r.out).toContain('Oberfläche der vorherigen Version wiederverwenden');
    expect(execFileSync('cat', [join(work, 'dist', 'index.html')], { encoding: 'utf8' })).toBe('alt');
    expect(execFileSync('cat', [join(root, 'npm-calls')], { encoding: 'utf8' }).match(/run build:ui/g)).toHaveLength(1);
  });

  it('Server antwortet nach dem Start nicht ⇒ ebenfalls zurück', () => {
    const before = git(work, 'rev-parse', 'HEAD');
    publish('NO_START');
    const r = update();
    expect(r.code, r.out).toBe(2);
    expect(git(work, 'rev-parse', 'HEAD')).toBe(before);
  });

  it('neue Version hob den Datenstand an und scheitert ⇒ Kopie von vor dem Update zurück, dann alte Version', () => {
    // ältere Kopie aus einem früheren Update darf NICHT genommen werden
    mkdirSync(join(work, 'data', 'backups'));
    writeFileSync(join(work, 'data', 'backups', 'vor-update-v20-1000.json'), '{}');
    publish('MIGRATES');
    publish('NO_START');
    const r = update();
    expect(r.code, r.out).toBe(2);
    const restored = execFileSync('cat', [join(root, 'restored')], { encoding: 'utf8' })
      .trim()
      .split('\n');
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatch(/data\/backups\/vor-update-v25-\d+\.json$/);
    expect(r.out).toContain('Datenstand von vor dem Update');
  });

  it('als root: Kopie wird mit den Rechten des Dienstnutzers zurückgespielt, nicht als root (H5)', () => {
    publish('MIGRATES');
    publish('NO_START');
    const r = update('0', undefined, 'kompass');
    expect(r.code, r.out).toBe(2);
    const as = execFileSync('cat', [join(root, 'restored-as')], { encoding: 'utf8' })
      .trim()
      .split('\n');
    expect(as).toHaveLength(1);
    expect(as[0]).toMatch(/^kompass data\/backups\/vor-update-v25-\d+\.json$/);
    expect(existsSync(join(root, 'restored'))).toBe(false); // nicht als root
  });

  it('als root: Zurücklegen scheitert ⇒ auch der Befehl zum Nachholen läuft als Dienstnutzer', () => {
    writeFileSync(join(root, 'RESTORE_FAILS'), 'x');
    publish('MIGRATES');
    publish('NO_START');
    const r = update('0', undefined, 'kompass');
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain('Von Hand: runuser -u kompass -- node server/restore-cli.ts "data/backups/vor-update-v25-');
  });

  it('keine neue Version, aber Server antwortet nicht ⇒ klare Meldung, kein Zurück', () => {
    writeFileSync(join(work, 'NO_START'), 'x'); // lokal kaputt (nicht im Git), auf GitHub nichts Neues
    const r = update();
    expect(r.code).toBe(1);
    expect(r.out).toContain('keine neue Version');
  });

  it('neue Version läuft, kann aber nicht speichern (Platte voll) ⇒ laute Meldung (Code 3), kein sinnloses Zurück', () => {
    publish('SAVE_FAILS');
    const before = git(work, 'rev-parse', 'HEAD');
    const r = update();
    expect(r.code, r.out).toBe(3);
    expect(r.out).toContain('kann aber db.json nicht speichern');
    expect(r.out).not.toContain('✔ Kompass läuft');
    expect(git(work, 'rev-parse', 'HEAD')).not.toBe(before);
  });

  it('laufender Server kann schon vorher nicht speichern ⇒ kein Update, kein Neustart (würde Änderungen verlieren)', () => {
    publish();
    const before = git(work, 'rev-parse', 'HEAD');
    writeFileSync(join(work, 'SAVE_FAILS'), 'x'); // der laufende Server meldet 503
    const r = update();
    expect(r.code, r.out).toBe(3);
    expect(r.out).toContain('Erst Platz schaffen');
    expect(git(work, 'rev-parse', 'HEAD')).toBe(before);
  });
});
