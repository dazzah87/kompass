// Nächtliches Update (systemd-Zeitplan): nur mit AUTO_UPDATE=1, sonst entfernt; Ergebnis-Datei für den Hinweis am Zahnrad.
// systemctl ist nachgestellt; die Unit-Dateien landen in einem Temp-Ordner.
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

let root = '';
let work = '';
const exe = (file: string, body: string) => {
  writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(file, 0o755);
};
const calls = () => (existsSync(join(root, 'calls')) ? readFileSync(join(root, 'calls'), 'utf8') : '');
const units = () => join(root, 'systemd');

function run(script: string, ...args: string[]) {
  const r = spawnSync('bash', [`scripts/${script}`, ...args], {
    cwd: work,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH}`, KOMPASS_SYSTEMD_DIR: units() },
  });
  return { code: r.status, out: r.stdout + r.stderr };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pk-auto-'));
  work = join(root, 'kompass');
  mkdirSync(join(root, 'bin'));
  mkdirSync(units());
  mkdirSync(join(work, 'scripts'), { recursive: true });
  for (const f of ['install-linux-autoupdate.sh', 'auto-update.sh']) copyFileSync(join(import.meta.dirname, f), join(work, 'scripts', f));
  exe(join(root, 'bin', 'systemctl'), `echo "systemctl $*" >> "${join(root, 'calls')}"`);
  exe(join(root, 'bin', 'node'), `exec "${process.execPath}" "$@"`);
});

describe('install-linux-autoupdate.sh', () => {
  it('ohne AUTO_UPDATE=1: nichts einrichten', () => {
    const r = run('install-linux-autoupdate.sh');
    expect(r.code).toBe(0);
    expect(existsSync(join(units(), 'kompass-update.timer'))).toBe(false);
    expect(calls()).toBe('');
  });

  it('AUTO_UPDATE=1: Zeitplan um 4 Uhr Ortszeit, Update im Kompass-Ordner', () => {
    writeFileSync(join(work, '.env'), 'TZ=Europe/Berlin\nAUTO_UPDATE=1\n');
    const r = run('install-linux-autoupdate.sh');
    expect(r.code).toBe(0);
    const timer = readFileSync(join(units(), 'kompass-update.timer'), 'utf8');
    expect(timer).toContain('OnCalendar=*-*-* 04:00:00 Europe/Berlin');
    expect(timer).toContain('Persistent=true');
    const service = readFileSync(join(units(), 'kompass-update.service'), 'utf8');
    expect(service).toContain(`ExecStart=/bin/bash ${work}/scripts/auto-update.sh`);
    expect(service).toContain('Type=oneshot');
    expect(calls()).toContain('enable --now kompass-update.timer');
    // zweiter Lauf ohne Änderung: kein daemon-reload
    writeFileSync(join(root, 'calls'), '');
    run('install-linux-autoupdate.sh');
    expect(calls()).not.toContain('daemon-reload');
  });

  it('wieder aus (AUTO_UPDATE=0 oder remove): Zeitplan entfernt', () => {
    writeFileSync(join(work, '.env'), 'AUTO_UPDATE=1\n');
    run('install-linux-autoupdate.sh');
    writeFileSync(join(work, '.env'), 'AUTO_UPDATE=0\n');
    expect(run('install-linux-autoupdate.sh').out).toContain('Nächtliches Update aus');
    expect(existsSync(join(units(), 'kompass-update.timer'))).toBe(false);
    expect(calls()).toContain('disable --now kompass-update.timer');
    writeFileSync(join(work, '.env'), 'AUTO_UPDATE=1\n');
    run('install-linux-autoupdate.sh');
    run('install-linux-autoupdate.sh', 'remove');
    expect(existsSync(join(units(), 'kompass-update.service'))).toBe(false);
  });

  it('ungültige Zeitzone landet nicht in der Unit-Datei', () => {
    writeFileSync(join(work, '.env'), 'AUTO_UPDATE=1\nTZ=Europe/Berlin;rm\n');
    expect(run('install-linux-autoupdate.sh').code).toBe(1);
    expect(existsSync(join(units(), 'kompass-update.timer'))).toBe(false);
  });
});

describe('auto-update.sh', () => {
  const fakeUpdate = (body: string) => exe(join(work, 'scripts', 'update.sh'), body);
  const result = () =>
    JSON.parse(readFileSync(join(work, '.update', 'auto.json'), 'utf8')) as { at: string; code: number; message: string };

  it('gelungen: Code 0, keine Meldung', () => {
    fakeUpdate('echo "✔ Kompass läuft"');
    expect(run('auto-update.sh').code).toBe(0);
    expect(result()).toMatchObject({ code: 0, message: '' });
    expect(Date.parse(result().at)).toBeGreaterThan(Date.now() - 60_000);
  });

  it('fehlgeschlagen: Code und letzte ✘-Zeile ohne Farben und Anführungszeichen', () => {
    fakeUpdate(`printf '\\n\\033[1;31m✘ Holen fehlgeschlagen (Internet? "gh")\\033[0m\\n' >&2; exit 1`);
    const r = run('auto-update.sh');
    expect(r.code).toBe(1);
    expect(r.out).toContain('Holen fehlgeschlagen'); // Protokoll auch im Journal
    expect(result()).toMatchObject({ code: 1, message: 'Holen fehlgeschlagen (Internet? gh)' });
    expect(readFileSync(join(work, '.update', 'auto-update.log'), 'utf8')).toContain('Holen fehlgeschlagen');
  });

  it('von systemd abgebrochen: Ergebnis steht da, und das Zurücklegen in update.sh läuft zu Ende', async () => {
    fakeUpdate(`trap 'sleep 0.5; touch zurueckgelegt; exit 130' TERM; touch laeuft; sleep 30 & wait`);
    const p = spawn('bash', ['scripts/auto-update.sh'], { cwd: work, detached: true, stdio: 'ignore' });
    const ended = new Promise<number | null>((done) => p.on('exit', done));
    await expect.poll(() => existsSync(join(work, 'laeuft')), { timeout: 10_000 }).toBe(true);
    process.kill(-p.pid!, 'SIGTERM'); // wie systemd: an alle Prozesse der Einheit
    expect(await ended).toBe(143);
    expect(result().code).toBe(143);
    expect(result().message).toContain('Abgebrochen');
    expect(existsSync(join(work, 'zurueckgelegt'))).toBe(true);
  });

  it('zurückgenommen: Code 2', () => {
    fakeUpdate('echo "↩ zurück"; exit 2');
    expect(run('auto-update.sh').code).toBe(2);
    expect(result().code).toBe(2);
  });
});
