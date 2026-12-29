// scripts/piper.sh: Vorlesestimme Eva einrichten – nur mit passendem Prüfwert, Fehler hinterlassen nichts Halbes.
// curl ist nachgestellt (kein Netz in Tests): liefert Unsinn, dessen Prüfwert nie passt.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Version aus der Paketliste: muss zu PIPER_VERSION in piper.sh passen, sonst wird „schon eingerichtet“ rot */
const VERSION = /^piper-tts==(\S+)/m.exec(readFileSync(join(import.meta.dirname, 'piper-requirements.txt'), 'utf8'))?.[1];

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'pk-piper-'));
  mkdirSync(join(root, 'scripts'));
  mkdirSync(join(root, 'bin'));
  copyFileSync(join(import.meta.dirname, 'piper.sh'), join(root, 'scripts', 'piper.sh'));
  writeFileSync(
    join(root, 'bin', 'curl'),
    '#!/usr/bin/env bash\necho "$*" >> "$HOME/curl-calls"\nwhile [ $# -gt 0 ]; do [ "$1" = -o ] && out="$2"; shift; done\necho unsinn > "$out"\n',
  );
  chmodSync(join(root, 'bin', 'curl'), 0o755);
  const run = (arch = 'Linux-x86_64') => {
    const r = spawnSync('bash', ['scripts/piper.sh'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH}`, HOME: root, KOMPASS_TEST_ARCH: arch },
    });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  return { root, run, curled: () => existsSync(join(root, 'curl-calls')) };
}

describe('npm run update → Vorlesestimme Eva (scripts/piper.sh)', () => {
  it('nicht Linux ⇒ nichts zu tun, kein Fehler', () => {
    const s = setup();
    const r = s.run('Darwin-arm64');
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('Gerätestimme');
    expect(s.curled()).toBe(false);
  });
  it('schon eingerichtet ⇒ nichts laden', () => {
    const s = setup();
    mkdirSync(join(s.root, '.piper', 'venv', 'bin'), { recursive: true });
    mkdirSync(join(s.root, '.piper', 'voices'));
    writeFileSync(join(s.root, '.piper', 'venv', 'bin', 'python'), '');
    chmodSync(join(s.root, '.piper', 'venv', 'bin', 'python'), 0o755);
    writeFileSync(join(s.root, '.piper', 'voices', 'de_DE-eva_k-x_low.onnx'), '');
    const py = spawnSync('python3', ['-c', 'import sys; print("%d.%d" % sys.version_info[:2])'], { encoding: 'utf8' }).stdout.trim();
    writeFileSync(join(s.root, '.piper', 'stand'), `piper-tts ${VERSION} de_DE-eva_k-x_low py${py}\n`);
    const r = s.run();
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('ist eingerichtet');
    expect(s.curled()).toBe(false);
  });
  it('alte Fassung (rhasspy/piper) oder andere Python-Version ⇒ neu einrichten', () => {
    const s = setup();
    mkdirSync(join(s.root, '.piper', 'piper'), { recursive: true });
    mkdirSync(join(s.root, '.piper', 'voices'));
    writeFileSync(join(s.root, '.piper', 'stand'), '2023.11.14-2 de_DE-eva_k-x_low\n');
    const r = s.run();
    expect(r.out).not.toContain('ist eingerichtet');
    expect(s.curled()).toBe(true);
    expect(existsSync(join(s.root, '.piper', 'piper'))).toBe(true); // bisherige Fassung bleibt, bis die neue fertig ist
  });
  it('Python ohne venv (Debian: python3-venv fehlt) ⇒ klarer Hinweis, nichts geladen', () => {
    const s = setup();
    writeFileSync(join(s.root, 'bin', 'python3'), '#!/usr/bin/env bash\nexit 1\n');
    chmodSync(join(s.root, 'bin', 'python3'), 0o755);
    const r = s.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('python3-venv');
    expect(s.curled()).toBe(false);
  });
  it('Prüfwert passt nicht ⇒ Fehler, nichts übernommen, keine Reste', () => {
    const s = setup();
    const r = s.run('Linux-aarch64');
    expect(r.code).toBe(1);
    expect(r.out).toContain('Prüfwert stimmt nicht');
    expect(existsSync(join(s.root, '.piper'))).toBe(false);
    expect(existsSync(join(s.root, '.piper.new'))).toBe(false);
  });
});
