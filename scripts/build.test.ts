// scripts/build.sh als root: Bauen über den Nutzer „kompass-bau“ – root fasst nur an, was ihm schon gehört.
// root, runuser, chown, useradd und npm sind nachgestellt.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import viteConfig from '../vite.config.ts';

const exe = (file: string, body: string) => { writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`); chmodSync(file, 0o755); };

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'pk-build-'));
  const work = join(root, 'kompass');
  mkdirSync(join(work, 'scripts'), { recursive: true }); mkdirSync(join(root, 'bin'));
  copyFileSync(join(import.meta.dirname, 'build.sh'), join(work, 'scripts', 'build.sh'));
  const log = join(root, 'calls');
  for (const cmd of ['useradd', 'chown', 'npm']) exe(join(root, 'bin', cmd), `echo "${cmd} $*" >> "${log}"`);
  exe(join(root, 'bin', 'runuser'), `echo "runuser $*" >> "${log}"; shift 3; exec "$@"`);
  const run = (owner: string) => {
    const r = spawnSync('bash', ['scripts/build.sh'], { cwd: work, encoding: 'utf8', env: { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH}`, KOMPASS_TEST_UID: '0', KOMPASS_TEST_OWNER: owner, KOMPASS_BUILD_USER: 'kompass-bau-test', KOMPASS_BUILD_HOME: join(root, 'bau'), GEHEIM: 'root-token' } });
    let calls = ''; try { calls = readFileSync(log, 'utf8'); } catch { /* keine */ }
    return { code: r.status, out: r.stdout + r.stderr, calls };
  };
  return { work, run };
}

describe('scripts/build.sh als root', () => {
  it('baut als Bau-Nutzer mit frischer Umgebung (ohne Geheimnisse von root)', () => {
    const s = setup();
    const r = s.run('root');
    expect(r.code, r.out).toBe(0);
    expect(r.calls).toMatch(/runuser -u kompass-bau-test -- env -i PATH=\S+ HOME=\S+bau npm_config_cache=\S+ .*npm ci --no-fund --no-audit --ignore-scripts/);
    expect(r.calls).toContain('npm run build:ui');
    expect(r.calls).toContain('chown -R kompass-bau-test: node_modules');
    expect(r.calls).not.toContain('GEHEIM');
  });
  it('Ordner gehören schon dem Bau-Nutzer ⇒ root ändert darin nichts (keine Verknüpfungen verfolgen)', () => {
    const s = setup();
    const r = s.run('kompass-bau-test');
    expect(r.code, r.out).toBe(0);
    expect(r.calls).not.toContain('chown -R');
  });
  it('Ordner gehört jemand anderem ⇒ abgebrochen, nichts gebaut', () => {
    const s = setup();
    const r = s.run('fremd');
    expect(r.code).toBe(1);
    expect(r.out).toContain('gehört weder root');
    expect(r.calls).not.toContain('npm');
  });
  it('Verknüpfung in dist/ nach dem Bauen ⇒ Fehler (der Dienst liefert dist/ aus)', () => {
    const s = setup();
    mkdirSync(join(s.work, 'dist'));
    symlinkSync('/etc/hostname', join(s.work, 'dist', 'x'));
    const r = s.run('kompass-bau-test');
    expect(r.code).toBe(1);
    expect(r.out).toContain('Verknüpfungen');
  });
});

describe('Bauen ohne Zugriff auf .env', () => {
  it('Vite liest keine .env (die darf der Bau-Nutzer nicht lesen – sonst scheitert jedes Update)', () => {
    expect((viteConfig as { envDir?: unknown }).envDir).toBe(false);
  });
});
