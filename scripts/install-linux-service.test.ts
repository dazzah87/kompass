// Linux-Dienst (systemd): Unit-Datei mit Haertung, nur lokal lauschen, schreiben nur in data/.
// root, systemctl, useradd usw. sind nachgestellt; die Unit landet in einem Temp-Ordner.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

let root = '';
let work = '';
const exe = (file: string, body: string) => { writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`); chmodSync(file, 0o755); };

function run(...args: string[]) {
  const r = spawnSync('bash', ['scripts/install-linux-service.sh', ...args], {
    cwd: work, encoding: 'utf8',
    env: { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH}`, KOMPASS_UNIT_FILE: join(root, 'kompass.service'), KOMPASS_LOG_DIR: join(root, 'log') },
  });
  return { code: r.status, out: r.stdout + r.stderr, calls: (() => { try { return readFileSync(join(root, 'calls'), 'utf8'); } catch { return ''; } })() };
}
const unit = () => readFileSync(join(root, 'kompass.service'), 'utf8');

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pk-linux-'));
  work = join(root, 'kompass');
  mkdirSync(join(root, 'bin'));
  mkdirSync(join(work, 'scripts'), { recursive: true });
  mkdirSync(join(work, 'server')); mkdirSync(join(work, 'dist'));
  writeFileSync(join(work, 'server', 'index.ts'), ''); writeFileSync(join(work, 'dist', 'index.html'), '');
  copyFileSync(join(import.meta.dirname, 'install-linux-service.sh'), join(work, 'scripts', 'install-linux-service.sh'));
  copyFileSync(join(import.meta.dirname, 'rotate-log.sh'), join(work, 'scripts', 'rotate-log.sh'));
  // „root“ sein; alles, was das System verändert, wird nur mitprotokolliert
  exe(join(root, 'bin', 'id'), '[ "$1" = "-gn" ] && { echo kompass; exit 0; }; echo 0');
  for (const cmd of ['systemctl', 'useradd', 'runuser', 'chown']) exe(join(root, 'bin', cmd), `echo "${cmd} $*" >> "${join(root, 'calls')}"; [ "$1" = "is-active" ] && exit 3; exit 0`);
});

describe('npm run service:install (Linux)', () => {
  it('legt einen gehärteten Dienst an, der nur lokal lauscht und nur in data/ schreibt', () => {
    const r = run();
    expect(r.code, r.out).toBe(0);
    const u = unit();
    expect(u).toContain('User=kompass');
    expect(u).toContain(`WorkingDirectory=${work}`);
    expect(u).toContain('Environment=HOST=127.0.0.1');
    expect(u).toContain('ProtectSystem=strict');
    expect(u).toContain('NoNewPrivileges=yes');
    expect(u).toMatch(new RegExp(`^ReadWritePaths=${join(work, 'data')}$`, 'm'));
    expect(r.calls).toContain('systemctl enable --now kompass');
    expect(r.calls).toContain(`chown -R kompass: ${join(work, 'data')}`);
  });

  it('HOST aus .env zählt nicht – sonst stünde Kompass offen im Internet', () => {
    writeFileSync(join(work, '.env'), 'HOST=0.0.0.0\nPORT=9000\n');
    expect(run().code).toBe(0);
    expect(unit()).toContain('Environment=HOST=127.0.0.1');
  });

  it('BACKUP_DIR darf zusätzlich beschrieben werden', () => {
    const backup = join(root, 'sicherung'); mkdirSync(backup);
    writeFileSync(join(work, '.env'), `BACKUP_DIR=${backup}\n`);
    expect(run().code).toBe(0);
    expect(unit()).toMatch(new RegExp(`^ReadWritePaths=${join(work, 'data')} ${backup}$`, 'm'));
  });

  it('BACKUP_DIR fehlt oder ist relativ ⇒ klare Meldung, kein Dienst', () => {
    writeFileSync(join(work, '.env'), `BACKUP_DIR=${join(root, 'gibtsnicht')}\n`);
    const a = run();
    expect(a.code).toBe(1); expect(a.out).toContain('gibt es nicht');
    writeFileSync(join(work, '.env'), 'BACKUP_DIR=sicherung\n');
    const b = run();
    expect(b.code).toBe(1); expect(b.out).toContain('vollem Pfad');
    expect(b.calls).not.toContain('enable');
  });

  it('DATA_DIR = Kompass-Ordner ⇒ abgelehnt (sonst gehörte der Code dem Dienst)', () => {
    writeFileSync(join(work, '.env'), 'DATA_DIR=.\n');
    const r = run();
    expect(r.code).toBe(1); expect(r.out).toContain('DATA_DIR darf nicht');
    expect(r.calls).not.toContain('chown');
  });

  it('Protokoll-Ordner bleibt root (systemd schreibt dort als root)', () => {
    const r = run();
    expect(r.calls).toContain(`chown root:root ${join(root, 'log')}`);
    expect(r.calls).not.toContain(`kompass: ${join(root, 'log')}`);
  });

  it('unbekannter Befehl ⇒ Fehler', () => {
    expect(run('neustart').code).toBe(1);
  });
});
