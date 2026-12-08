// npm run update: läuft die neue Version nicht, geht es automatisch zur vorherigen zurück.
// Echte Git-Kopie in einem Temp-Ordner; npm, curl und der Dienst-Start sind nachgestellt.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = join(import.meta.dirname, 'update.sh');
let root = '';
let work = '';
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).trim();
const exe = (file: string, body: string) => { writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`); chmodSync(file, 0o755); };

/** Neue Version im „GitHub“ (origin) – mit Datei, die einen Fehler auslöst */
function publish(flag?: string) {
  const dev = join(root, 'dev');
  if (flag) writeFileSync(join(dev, flag), 'x'); else writeFileSync(join(dev, 'ok.txt'), String(Date.now()));
  git(dev, 'add', '-A'); git(dev, 'commit', '-qm', `neu ${flag ?? 'ok'}`); git(dev, 'push', '-q', 'origin', 'HEAD:main');
}
function update(uid = '1000') {
  const r = spawnSync('bash', ['scripts/update.sh'], {
    cwd: work, encoding: 'utf8',
    env: { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH}`, HOME: root, KOMPASS_HEALTH_TRIES: '2', KOMPASS_HEALTH_SLEEP: '0', KOMPASS_TEST_UID: uid },
  });
  return { code: r.status, out: r.stdout + r.stderr };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pk-update-'));
  mkdirSync(join(root, 'bin'));
  // npm: Bauen scheitert, wenn BUILD_FAILS im Stand liegt
  // npm ci mit MIGRATES im Stand: der neue Server hebt den Datenstand an (legt wie server/backup.ts eine Kopie an);
  // (Zeitstempel ganze Sekunde + mehr als 1 s: sonst liegt „v25“ gelegentlich vor dem Update-Beginn in ms und wird übersprungen)
  // npm run restore: wird nur mitprotokolliert
  exe(join(root, 'bin', 'npm'), [
    'echo "$*" >> "$HOME/npm-calls"',
    '[ "$1 $2" = "run restore" ] && { echo "$4" >> "$HOME/restored"; exit 0; }',
    '[ "$1" = "ci" ] && [ -f MIGRATES ] && { mkdir -p data/backups; t=$(date +%s); touch "data/backups/vor-update-v26-$(( t * 1000 + 1900 )).json" "data/backups/vor-update-v25-$(( t * 1000 + 1500 )).json"; }',
    '[ "$1 $2" = "run build" ] && [ -f BUILD_FAILS ] && { echo "Fehler beim Bauen" >&2; exit 1; }; exit 0',
  ].join('\n'));
  // curl (/api/health): antwortet nicht, wenn NO_START im Stand liegt; mit SAVE_FAILS wie der Server bei voller
  // Platte (503, ok:false – curl -f gäbe dann nichts aus); sonst „gerade gestartet“
  exe(join(root, 'bin', 'curl'), `[ -f NO_START ] && exit 7; case " $* " in *" -f"*) [ -f SAVE_FAILS ] && exit 22;; esac; ok=true; [ -f SAVE_FAILS ] && ok=false; printf '{"ok":%s,"startedAt":"%s"}' "$ok" "$(date -u +%Y-%m-%dT%H:%M:%S.000Z)"`);
  git(root, 'init', '-q', '--bare', '-b', 'main', 'origin.git');
  git(root, 'clone', '-q', join(root, 'origin.git'), 'dev');
  const dev = join(root, 'dev');
  mkdirSync(join(dev, 'scripts'));
  copyFileSync(SCRIPT, join(dev, 'scripts', 'update.sh'));
  exe(join(dev, 'scripts', 'service.sh'), 'exit 0');
  writeFileSync(join(dev, '.gitignore'), 'data/\n');
  git(dev, 'checkout', '-qb', 'main'); git(dev, 'add', '-A'); git(dev, 'commit', '-qm', 'start'); git(dev, 'push', '-q', 'origin', 'main');
  git(root, 'clone', '-q', join(root, 'origin.git'), 'work');
  work = join(root, 'work');
  mkdirSync(join(work, 'data')); writeFileSync(join(work, 'data', 'db.json'), '{"familie":true}');
});

describe('npm run update', () => {
  it('als root ohne Installationsskripte der Pakete, als normaler Nutzer wie gewohnt', () => {
    publish();
    expect(update('0').code).toBe(0);
    const calls = () => execFileSync('cat', [join(root, 'npm-calls')], { encoding: 'utf8' }).split('\n').filter((l) => l.startsWith('ci'));
    expect(calls()).toEqual(['ci --no-fund --no-audit --ignore-scripts']);
    publish();
    expect(update().code).toBe(0);
    expect(calls()[1]).toBe('ci --no-fund --no-audit');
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
    const restored = execFileSync('cat', [join(root, 'restored')], { encoding: 'utf8' }).trim().split('\n');
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatch(/data\/backups\/vor-update-v25-\d+\.json$/);
    expect(r.out).toContain('Datenstand von vor dem Update');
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
