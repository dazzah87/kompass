// Linux-Dienst (systemd): Unit-Datei mit Haertung, nur lokal lauschen, schreiben nur in data/.
// root, systemctl, useradd usw. sind nachgestellt; die Unit landet in einem Temp-Ordner.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

let root = '';
let work = '';
const exe = (file: string, body: string) => {
  writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(file, 0o755);
};

function run(...args: string[]) {
  return runWith({}, ...args);
}
function runWith(env: Record<string, string>, ...args: string[]) {
  const r = spawnSync('bash', ['scripts/install-linux-service.sh', ...args], {
    cwd: work,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${join(root, 'bin')}:${process.env.PATH}`,
      KOMPASS_UNIT_FILE: join(root, 'kompass.service'),
      KOMPASS_LOG_DIR: join(root, 'log'),
      KOMPASS_LOGROTATE_FILE: join(root, 'logrotate.d', 'kompass'),
      KOMPASS_START_WAIT: '0',
      ...env,
    },
  });
  return {
    code: r.status,
    out: r.stdout + r.stderr,
    calls: (() => {
      try {
        return readFileSync(join(root, 'calls'), 'utf8');
      } catch {
        return '';
      }
    })(),
  };
}
const unit = () => readFileSync(join(root, 'kompass.service'), 'utf8');

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pk-linux-'));
  work = join(root, 'kompass');
  mkdirSync(join(root, 'bin'));
  mkdirSync(join(root, 'logrotate.d'));
  mkdirSync(join(work, 'scripts'), { recursive: true });
  mkdirSync(join(work, 'server'));
  mkdirSync(join(work, 'dist'));
  writeFileSync(join(work, 'server', 'index.ts'), '');
  writeFileSync(join(work, 'dist', 'index.html'), '');
  copyFileSync(join(import.meta.dirname, 'install-linux-service.sh'), join(work, 'scripts', 'install-linux-service.sh'));
  copyFileSync(join(import.meta.dirname, 'rotate-log.sh'), join(work, 'scripts', 'rotate-log.sh'));
  // „root“ sein; alles, was das System verändert, wird nur mitprotokolliert
  exe(join(root, 'bin', 'id'), '[ "$1" = "-gn" ] && { echo kompass; exit 0; }; echo 0');
  for (const cmd of ['useradd', 'groupadd', 'runuser', 'chown', 'chgrp'])
    exe(join(root, 'bin', cmd), `echo "${cmd} $*" >> "${join(root, 'calls')}"; exit 0`);
  systemd(true);
  // Node liegt (wie empfohlen) systemweit – hier im Temp-Ordner, egal wo das echte Node des Testlaufs liegt
  exe(join(root, 'bin', 'node'), `exec "${process.execPath}" "$@"`);
});

/** systemctl nachstellen: aktiv erst nach dem Starten; `stays` = false ⇒ stürzt gleich wieder ab (Neustarts zählen hoch) */
function systemd(stays: boolean) {
  const calls = join(root, 'calls');
  exe(
    join(root, 'bin', 'systemctl'),
    [
      `echo "systemctl $*" >> "${calls}"`,
      `if [ "$1" = "is-active" ]; then ${stays ? `grep -q -e "enable --now" -e "systemctl start" "${calls}" && exit 0;` : ''} exit 3; fi`,
      `[ "$1" = "show" ] && { echo ${stays ? 0 : 2}; exit 0; }`,
      'exit 0',
    ].join('\n'),
  );
}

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
    // Startet er nicht, nicht endlos (jeder Versuch kostet Platte): Grenze gehört in [Unit], Start setzt sie zurück
    expect(u).toMatch(/^OOMPolicy=continue$/m);
    expect(u.split('[Service]')[0]).toMatch(/^StartLimitIntervalSec=600\nStartLimitBurst=10$/m);
    expect(r.calls).toMatch(/systemctl reset-failed kompass\n(.*\n)*systemctl enable --now/);
  });

  it('HOST aus .env zählt nicht – sonst stünde Kompass offen im Internet', () => {
    writeFileSync(join(work, '.env'), 'HOST=0.0.0.0\nPORT=9000\n');
    expect(run().code).toBe(0);
    expect(unit()).toContain('Environment=HOST=127.0.0.1');
  });

  it('BACKUP_DIR darf zusätzlich beschrieben werden', () => {
    const backup = join(root, 'sicherung');
    mkdirSync(backup);
    writeFileSync(join(work, '.env'), `BACKUP_DIR=${backup}\n`);
    expect(run().code).toBe(0);
    expect(unit()).toMatch(new RegExp(`^ReadWritePaths=${join(work, 'data')} -${backup}$`, 'm')); // „-“: fehlt der Ordner später, startet Kompass trotzdem (Hinweis statt Ausfall)
  });

  it('BACKUP_DIR: Dienst schreibt, Gruppe „kompass-sicherung“ darf lesen (Abholen von einem anderen Rechner)', () => {
    const backup = join(root, 'sicherung');
    mkdirSync(backup);
    writeFileSync(join(backup, 'kompass-2026-12-01.json.enc'), 'x', { mode: 0o600 });
    writeFileSync(join(work, '.env'), `BACKUP_DIR=${backup}\n`);
    const r = run();
    expect(r.code, r.out).toBe(0);
    expect(r.calls).toContain('groupadd --system kompass-sicherung');
    expect(r.calls).toContain(`chown kompass:kompass-sicherung ${backup}`);
    expect(statSync(backup).mode & 0o7777).toBe(0o2750);
    // Dateien darin fasst root nicht an (Verknüpfungen des Dienstes könnten auf Systemdateien zeigen)
    expect(r.calls).not.toContain('chgrp');
    expect(statSync(join(backup, 'kompass-2026-12-01.json.enc')).mode & 0o777).toBe(0o600);
  });

  it('BACKUP_DIR fehlt oder ist relativ ⇒ klare Meldung, kein Dienst', () => {
    writeFileSync(join(work, '.env'), `BACKUP_DIR=${join(root, 'gibtsnicht')}\n`);
    const a = run();
    expect(a.code).toBe(1);
    expect(a.out).toContain('gibt es nicht');
    writeFileSync(join(work, '.env'), 'BACKUP_DIR=sicherung\n');
    const b = run();
    expect(b.code).toBe(1);
    expect(b.out).toContain('vollem Pfad');
    expect(b.calls).not.toContain('enable');
  });

  it('DATA_DIR = Kompass-Ordner ⇒ abgelehnt (sonst gehörte der Code dem Dienst)', () => {
    writeFileSync(join(work, '.env'), 'DATA_DIR=.\n');
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('DATA_DIR darf nicht');
    expect(r.calls).not.toContain('chown');
  });

  it('Protokoll-Ordner bleibt root (systemd schreibt dort als root)', () => {
    const r = run();
    expect(r.calls).toContain(`chown root:root ${join(root, 'log')}`);
    expect(r.calls).not.toContain(`kompass: ${join(root, 'log')}`);
  });

  it('Protokoll wird im Dauerbetrieb von logrotate begrenzt (ohne Neustart); ohne logrotate nur ein Hinweis', () => {
    const r = run();
    expect(r.code, r.out).toBe(0);
    const rot = readFileSync(join(root, 'logrotate.d', 'kompass'), 'utf8');
    expect(rot).toContain(`${join(root, 'log')}/server.log {`);
    expect(rot).toMatch(/^\s+copytruncate$/m); // systemd hält die Datei offen
    expect(rot).toMatch(/^\s+maxsize 10M$/m);
    expect(rot).toMatch(/^\s+rotate 4$/m);
    const none = runWith({ KOMPASS_LOGROTATE_FILE: join(root, 'fehlt', 'kompass') });
    expect(none.code, none.out).toBe(0);
    expect(none.out).toMatch(/logrotate fehlt/);
    expect(run('remove').code).toBe(0);
    expect(() => readFileSync(join(root, 'logrotate.d', 'kompass'))).toThrow();
  });

  it('Dienst stürzt gleich nach dem Start ab ⇒ Fehler statt „läuft“', () => {
    systemd(false);
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('startet nicht');
    expect(r.out).not.toContain('✔ Dienst läuft');
  });

  // Braucht einen Ordner unter /home oder /root: der Nutzerordner des Testlaufs (Linux, GitHub Actions); am Mac übersprungen
  it.skipIf(!/^\/(home|root)\//.test(`${homedir()}/`))(
    'Node unter /home oder /root (z. B. nvm) ⇒ abgelehnt, das sähe der Dienst nicht',
    () => {
      const nvm = mkdtempSync(join(homedir(), '.pk-nvm-'));
      try {
        exe(join(nvm, 'node'), `exec "${process.execPath}" "$@"`);
        const r = runWith({ PATH: `${nvm}:${join(root, 'bin')}:${process.env.PATH}` });
        expect(r.code).toBe(1);
        expect(r.out).toContain('Node.js liegt unter /home oder /root');
        expect(r.calls).not.toContain('enable');
      } finally {
        rmSync(nvm, { recursive: true, force: true });
      }
    },
  );

  it('KOMPASS_USER/KOMPASS_HOST mit Zeilenumbruch oder root ⇒ abgelehnt (landen sonst in der Unit-Datei)', () => {
    expect(runWith({ KOMPASS_USER: 'root' }).code).toBe(1);
    expect(runWith({ KOMPASS_USER: 'kompass\nExecStartPre=/bin/sh' }).code).toBe(1);
    const r = runWith({ KOMPASS_HOST: '127.0.0.1\nExecStartPre=/bin/sh' });
    expect(r.code).toBe(1);
    expect(r.calls).not.toContain('chown');
  });

  it('Systemordner als DATA_DIR/BACKUP_DIR ⇒ abgelehnt (würden sonst ganz dem Dienst übergeben)', () => {
    for (const env of ['DATA_DIR=/var', 'BACKUP_DIR=/etc', 'DATA_DIR=/srv/']) {
      writeFileSync(join(work, '.env'), `${env}\n`);
      const r = run();
      expect(r.code, env).toBe(1);
      expect(r.out).toContain('eigenen Unterordner');
      expect(r.calls).not.toContain('chown');
    }
  });

  it('unbekannter Befehl ⇒ Fehler', () => {
    expect(run('neustart').code).toBe(1);
  });
});
