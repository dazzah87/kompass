// Nur ein Kompass je Datenordner (server/dataLock.ts)
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { alive, lockDataDir } from './dataLock.ts';

const dir = () => mkdtempSync(join(tmpdir(), 'kompass-lock-'));

describe('lockDataDir', () => {
  it('zweiter Kompass auf denselben Daten startet nicht; nach dem Freigeben geht es wieder', () => {
    const d = dir();
    const unlock = lockDataDir(d);
    expect(readFileSync(join(d, '.lock'), 'utf8')).toBe(String(process.pid));
    expect(() => lockDataDir(d, process.pid + 1)).toThrow(/läuft schon auf diesen Daten/);
    unlock();
    expect(existsSync(join(d, '.lock'))).toBe(false);
    lockDataDir(d, process.pid + 1)();
  });

  it('verwaiste Sperre (Absturz) wird übernommen', () => {
    const d = dir();
    writeFileSync(join(d, '.lock'), '999999999');
    const unlock = lockDataDir(d);
    expect(readFileSync(join(d, '.lock'), 'utf8')).toBe(String(process.pid));
    unlock();
  });
});

describe('alive', () => {
  const eperm = () => {
    throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
  };
  it('Nummer gehört nach dem Neustart einem fremden Prozess eines anderen Nutzers ⇒ verwaist (Kompass startet)', () => {
    expect(alive(4242, eperm, () => '/usr/sbin/sshd\0-D')).toBe(false);
  });
  it('anderer Nutzer, aber Node (z. B. Wiederherstellen als root) ⇒ läuft', () => {
    expect(alive(4242, eperm, () => 'node\0server/restore-cli.ts')).toBe(true);
  });
  it('nicht lesbar ⇒ vorsichtshalber läuft', () => {
    expect(
      alive(4242, eperm, () => {
        throw new Error('EACCES');
      }),
    ).toBe(true);
  });
  it('Prozess gibt es nicht ⇒ verwaist', () => {
    expect(
      alive(
        4242,
        () => {
          throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
        },
        () => 'node',
      ),
    ).toBe(false);
  });
});
