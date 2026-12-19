// npm run update: Pakete der laufenden Version überleben ein gescheitertes npm ci; nur ein Update zur Zeit.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { git, setupUpdate } from './updateFixture.ts';

let root = '';
let work = '';
let publish: (flag?: string) => void;
let update: (uid?: string, timeout?: number) => { code: number | null; out: string };

beforeEach(() => {
  ({ root, work, publish, update } = setupUpdate());
});
const stand = () => readFileSync(join(work, 'node_modules', 'stand'), 'utf8').trim();
const ciCalls = () =>
  readFileSync(join(root, 'npm-calls'), 'utf8')
    .split('\n')
    .filter((l) => l.startsWith('ci')).length;
const lockTo = (pid: number | string) => {
  mkdirSync(join(work, '.update'), { recursive: true });
  symlinkSync(String(pid), join(work, '.update', 'lock'));
};
// „fertig“ merkt sich den zuletzt fertig gebauten Stand (bleibt absichtlich)
const left = () => (existsSync(join(work, '.update')) ? readdirSync(join(work, '.update')).filter((f) => f !== 'fertig') : []);

describe('npm run update: Pakete und Sperre', () => {
  it('neue Version läuft ⇒ neue Pakete, nichts bleibt in .update/ liegen', () => {
    publish();
    const r = update();
    expect(r.code, r.out).toBe(0);
    expect(stand()).toBe(git(work, 'rev-parse', '--short', 'HEAD'));
    expect(left()).toEqual([]);
  });

  it('npm ci scheitert bei neuer Version ⇒ alte Pakete zurück, Rückweg ohne zweites npm ci (kein Internet nötig)', () => {
    const before = git(work, 'rev-parse', 'HEAD');
    publish('CI_FAILS');
    const r = update();
    expect(r.code, r.out).toBe(2);
    expect(git(work, 'rev-parse', 'HEAD')).toBe(before);
    expect(stand()).toBe('alt');
    expect(ciCalls()).toBe(1);
    expect(r.out).toContain('Pakete der vorherigen Version wiederverwenden');
    expect(left()).toEqual([]);
  });

  it('keine neue Version, npm ci scheitert ⇒ Pakete der laufenden Version zurück (startet auch nach Neustart)', () => {
    writeFileSync(join(work, 'CI_FAILS'), 'x'); // z. B. kein Internet
    const r = update();
    expect(r.code).toBe(1);
    expect(stand()).toBe('alt');
    expect(r.out).toContain('Pakete der laufenden Version zurückgelegt');
    expect(left()).toEqual([]);
  });

  it('früheres Update brach mitten im Installieren ab ⇒ dessen beiseitegelegte Pakete kommen zuerst zurück', () => {
    mkdirSync(join(work, '.update', 'node_modules'), { recursive: true });
    writeFileSync(join(work, '.update', 'node_modules', 'stand'), 'gut\n');
    writeFileSync(join(work, 'node_modules', 'stand'), 'halb\n');
    writeFileSync(join(work, 'CI_FAILS'), 'x');
    const r = update();
    expect(r.out).toContain('Pakete aus einem abgebrochenen Update zurückgelegt');
    expect(stand()).toBe('gut');
  });

  it('Update wird unterwegs abgebrochen (Strg-C, SSH weg) ⇒ Pakete der laufenden Version liegen wieder da', () => {
    writeFileSync(join(work, 'CI_HANGS'), 'x');
    update('1000', 1000);
    expect(stand()).toBe('alt');
    expect(left()).toEqual([]);
  });

  it('läuft schon ein Update ⇒ zweites bricht ab und fasst nichts an', () => {
    // ein Prozess, der wie update.sh heißt (Linux prüft den Namen, damit eine nach Neustart vergebene Nummer nicht zählt)
    const other = spawn('bash', ['-c', 'sleep 30; :', 'update.sh']);
    try {
      lockTo(other.pid!);
      publish();
      const before = git(work, 'rev-parse', 'HEAD');
      const r = update();
      expect(r.code).toBe(1);
      expect(r.out).toContain('Es läuft schon ein Update');
      expect(git(work, 'rev-parse', 'HEAD')).toBe(before);
      expect(stand()).toBe('alt');
      expect(readlinkSync(join(work, '.update', 'lock'))).toBe(String(other.pid)); // gehört dem anderen
    } finally {
      other.kill();
    }
  });

  it('Sperre eines abgestürzten Updates (Prozess gibt es nicht mehr) ⇒ wird übernommen und am Ende entfernt', () => {
    lockTo(999999999);
    publish();
    const r = update();
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('Sperre eines abgebrochenen Updates entfernt');
    expect(left()).toEqual([]);
  });

  it('verwaiste Sperre, die ein anderes Update gerade übernimmt ⇒ zweites bricht ab statt mitzulaufen', () => {
    const other = spawn('bash', ['-c', 'sleep 30; :', 'update.sh']);
    try {
      lockTo(999999999);
      symlinkSync(String(other.pid), join(work, '.update', 'takeover')); // der andere ist mitten in der Übernahme
      publish();
      const r = update();
      expect(r.code).toBe(1);
      expect(r.out).toContain('Es läuft schon ein Update');
      expect(stand()).toBe('alt');
    } finally {
      other.kill();
    }
  });

  it('Sperre ist eine kaputte Datei statt eines Verweises ⇒ wird trotzdem übernommen', () => {
    mkdirSync(join(work, '.update'), { recursive: true });
    writeFileSync(join(work, '.update', 'lock'), 'kaputt');
    publish();
    const r = update();
    expect(r.code, r.out).toBe(0);
    expect(left()).toEqual([]);
  });

  it('Übernahme-Zeichen eines abgestürzten Updates ⇒ wird weggeräumt, Update läuft', () => {
    lockTo(999999999);
    symlinkSync('999999998', join(work, '.update', 'takeover'));
    publish();
    const r = update();
    expect(r.code, r.out).toBe(0);
    expect(left()).toEqual([]);
  });

  it.skipIf(!existsSync('/proc/self/cmdline'))(
    'Nummer der Sperre gehört nach einem Neustart einem fremden Prozess ⇒ trotzdem übernommen',
    () => {
      const other = spawn('sleep', ['30']);
      try {
        lockTo(other.pid!);
        const r = update();
        expect(r.code, r.out).toBe(0);
        expect(r.out).toContain('Sperre eines abgebrochenen Updates entfernt');
      } finally {
        other.kill();
      }
    },
  );
});
