// scripts/build.sh als root: Bauen über den Nutzer „kompass-bau“ – root fasst nur an, was ihm schon gehört.
// root, runuser, chown, useradd und npm sind nachgestellt; Besitzer über Nutzer-Nummern (KOMPASS_TEST_*_UID).
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import viteConfig from '../vite.config.ts';

const exe = (file: string, body: string) => {
  writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(file, 0o755);
};
const me = String(process.getuid?.() ?? 0);
/** wem die vorhandenen Dateien (alle dem Testlauf) gelten: dem Bau-Nutzer, root oder keinem von beiden (gemischt) */
const UIDS = {
  bau: { KOMPASS_TEST_BUILD_UID: me, KOMPASS_TEST_ROOT_UID: '99999' },
  root: { KOMPASS_TEST_BUILD_UID: '99998', KOMPASS_TEST_ROOT_UID: me },
  gemischt: { KOMPASS_TEST_BUILD_UID: '99998', KOMPASS_TEST_ROOT_UID: '99999' },
};

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'pk-build-'));
  const work = join(root, 'kompass');
  mkdirSync(join(work, 'scripts'), { recursive: true });
  mkdirSync(join(root, 'bin'));
  copyFileSync(join(import.meta.dirname, 'build.sh'), join(work, 'scripts', 'build.sh'));
  const log = join(root, 'calls');
  for (const cmd of ['useradd', 'chown', 'npm']) exe(join(root, 'bin', cmd), `echo "${cmd} $*" >> "${log}"`);
  exe(join(root, 'bin', 'runuser'), `echo "runuser $*" >> "${log}"; shift 3; exec "$@"`);
  const run = (owner: keyof typeof UIDS, arg = '') => {
    const r = spawnSync('bash', ['scripts/build.sh', ...(arg ? [arg] : [])], {
      cwd: work,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${join(root, 'bin')}:${process.env.PATH}`,
        KOMPASS_TEST_UID: '0',
        ...UIDS[owner],
        KOMPASS_BUILD_USER: 'kompass-bau-test',
        KOMPASS_BUILD_HOME: join(root, 'bau'),
        GEHEIM: 'root-token',
      },
    });
    let calls = '';
    try {
      calls = readFileSync(log, 'utf8');
    } catch {
      /* keine */
    }
    return { code: r.status, out: r.stdout + r.stderr, calls };
  };
  const put = (dir: string, file: string) => {
    mkdirSync(join(work, dir), { recursive: true });
    writeFileSync(join(work, dir, file), 'x');
  };
  return { work, run, put };
}

describe('scripts/build.sh als root', () => {
  it('baut als Bau-Nutzer mit frischer Umgebung (ohne Geheimnisse von root); was ganz root gehört, bekommt er', () => {
    const s = setup();
    s.put('node_modules', 'paket');
    const r = s.run('root');
    expect(r.code, r.out).toBe(0);
    expect(r.calls).toMatch(
      /runuser -u kompass-bau-test -- env -i PATH=\S+ HOME=\S+bau npm_config_cache=\S+ .*npm ci --no-fund --no-audit --ignore-scripts/,
    );
    expect(r.calls).toContain('npm run build:ui');
    expect(r.calls).toContain('chown -R kompass-bau-test: node_modules');
    expect(r.calls).not.toContain('GEHEIM');
  });
  it('Ordner gehören schon ganz dem Bau-Nutzer ⇒ root ändert darin nichts', () => {
    const s = setup();
    s.put('dist', 'alt.js');
    const r = s.run('bau');
    expect(r.code, r.out).toBe(0);
    expect(r.calls).not.toContain('chown -R');
    expect(existsSync(join(s.work, 'dist', 'alt.js'))).toBe(true);
  });
  it('gemischte Besitzer (z. B. einmal von Hand als root gebaut) ⇒ Ordner neu angelegt statt darin etwas zu ändern', () => {
    const s = setup();
    s.put('dist', 'sw.js.map');
    const r = s.run('gemischt');
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('dist: gemischte Besitzer – neu angelegt');
    expect(existsSync(join(s.work, 'dist', 'sw.js.map'))).toBe(false);
    expect(r.calls).not.toContain('chown -R');
  });
  it('nur bauen, aber die Pakete mussten neu angelegt werden ⇒ doch installieren', () => {
    const s = setup();
    s.put('node_modules', 'paket');
    const r = s.run('gemischt', 'reuse');
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('Pakete fehlen');
    expect(r.calls).toContain('npm ci');
  });
  it('Verknüpfung in dist/ nach dem Bauen ⇒ Fehler (der Dienst liefert dist/ aus)', () => {
    const s = setup();
    mkdirSync(join(s.work, 'dist'));
    symlinkSync('/etc/hostname', join(s.work, 'dist', 'x'));
    const r = s.run('bau');
    expect(r.code).toBe(1);
    expect(r.out).toContain('Verknüpfungen');
  });
});

describe('Bauen ohne Zugriff auf .env', () => {
  it('Vite liest keine .env (die darf der Bau-Nutzer nicht lesen – sonst scheitert jedes Update)', () => {
    expect((viteConfig as { envDir?: unknown }).envDir).toBe(false);
  });
});
