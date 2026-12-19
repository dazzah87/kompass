// Zurückspielen: Rückweg, wenn mittendrin etwas scheitert – danach gelten wieder die bisherigen Fotos und die bisherige db.json.
import * as fs from 'node:fs';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seed } from './schema.ts';

const fail = vi.hoisted(() => ({ photos: false, rename: false, write: false }));
vi.mock('./bundle.ts', async (orig) => {
  const m = await orig<typeof import('./bundle.ts')>();
  return {
    ...m,
    writePhotos: (p: Record<string, string>, d: string) => {
      if (!fail.photos) return m.writePhotos(p, d);
      m.writePhotos(Object.fromEntries(Object.entries(p).slice(0, 1)), d); // halb geschrieben, dann Platte voll
      throw new Error('ENOSPC');
    },
  };
});
vi.mock('node:fs', async (orig) => {
  const m = await orig<typeof import('node:fs')>();
  const renameSync: typeof m.renameSync = (a, b) => {
    if (fail.rename && String(a).endsWith('db.json.tmp')) throw new Error('EIO');
    m.renameSync(a, b);
  };
  const writeFileSync: typeof m.writeFileSync = (f, ...rest) => {
    if (fail.write && String(f).endsWith('db.json.tmp')) throw new Error('ENOSPC');
    m.writeFileSync(f, ...rest);
  };
  return { ...m, default: { ...m, renameSync, writeFileSync }, renameSync, writeFileSync };
});
const { restoreBackup } = await import('./restore.ts');

afterEach(() => {
  fail.photos = false;
  fail.rename = false;
  fail.write = false;
});
const tmp = (p: string) => mkdtempSync(join(tmpdir(), `pk-${p}-`));

/** Datenordner mit db.json und einem alten Foto, dazu eine Sicherung mit zwei neuen Fotos */
function setup() {
  const dir = tmp('daten');
  writeFileSync(join(dir, 'db.json'), '{"alt":true}');
  mkdirSync(join(dir, 'photos'));
  writeFileSync(join(dir, 'photos', 'm-x.png'), 'altes-png');
  const b64 = (s: string) => Buffer.from(s).toString('base64');
  const file = join(tmp('quelle'), 'kompass-2026-12-09.json');
  writeFileSync(
    file,
    JSON.stringify({
      kind: 'kompass-sicherung',
      version: 1,
      db: JSON.stringify(seed()),
      photos: { 'm-a.jpg': b64('a'), 'm-b.jpg': b64('b') },
    }),
  );
  return { dir, file };
}
const photos = (dir: string) => readdirSync(join(dir, 'photos'));

describe('Zurückspielen mit Fotos – Rückweg', () => {
  it('Fotos lassen sich nicht schreiben ⇒ bisherige Fotos zurück, db.json unverändert', () => {
    const { dir, file } = setup();
    fail.photos = true;
    expect(() => restoreBackup(file, dir)).toThrow('ENOSPC');
    expect(photos(dir)).toEqual(['m-x.png']); // kein halb geschriebenes neues Foto daneben
    expect(readFileSync(join(dir, 'photos', 'm-x.png'), 'utf8')).toBe('altes-png');
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{"alt":true}');
  });

  it('db.json lässt sich nicht ersetzen ⇒ auch die Fotos gehen zurück (Fotos passen zur alten db.json)', () => {
    const { dir, file } = setup();
    fail.rename = true;
    expect(() => restoreBackup(file, dir)).toThrow('EIO');
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{"alt":true}');
    expect(photos(dir)).toEqual(['m-x.png']);
  });

  it('Zwischendatei lässt sich nicht schreiben (Platte voll) ⇒ Fotos zurück, keine Reste', () => {
    const { dir, file } = setup();
    fail.write = true;
    expect(() => restoreBackup(file, dir)).toThrow('ENOSPC');
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{"alt":true}');
    expect(photos(dir)).toEqual(['m-x.png']);
    expect(fs.existsSync(join(dir, 'db.json.tmp'))).toBe(false);
  });

  it('ohne Fehler: neue Fotos, die alten liegen beiseite', () => {
    const { dir, file } = setup();
    const r = restoreBackup(file, dir);
    expect(photos(dir)).toEqual(['m-a.jpg', 'm-b.jpg']);
    expect(fs.readdirSync(r.savedPhotosAs!)).toEqual(['m-x.png']);
  });
});

describe('Schlüssel in der Sicherung (H10)', () => {
  /** Sicherung mit einem verschlüsselten Konto (Schlüssel `sealWith`) und dem Schlüsseltext `key` */
  async function keyed(key: string, sealWith = randomBytes(32)) {
    const { seal } = await import('./secretBox.ts');
    const db = { ...seed(), accounts: [{ id: 'a1', secret: seal({ password: 'x' } as never, sealWith) }] };
    const file = join(tmp('quelle'), 'kompass-2026-12-09.json');
    writeFileSync(file, JSON.stringify({ kind: 'kompass-sicherung', version: 1, db: JSON.stringify(db), photos: {}, key }));
    const dir = tmp('daten');
    writeFileSync(join(dir, 'db.json'), '{"alt":true}');
    return { file, dir, sealWith };
  }

  it('ungültiger Schlüssel: schon der Probelauf meldet es, nichts wird geschrieben', async () => {
    const { file, dir } = await keyed('kaputt');
    expect(() => restoreBackup(file, dir, '', { probe: true })).toThrow('ungültig');
    expect(() => restoreBackup(file, dir)).toThrow('ungültig');
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{"alt":true}');
    expect(fs.existsSync(join(dir, 'secret.key'))).toBe(false);
  });

  it('Schlüssel passt nicht zu den Kalender-Zugängen: Probelauf zählt die Konten, die neu verbunden werden müssen', async () => {
    const { file, dir } = await keyed(randomBytes(32).toString('base64'));
    expect(restoreBackup(file, dir, '', { probe: true }).lockedAccounts).toBe(1);
  });

  it('passender Schlüssel: Probelauf und Zurückspielen klappen', async () => {
    const k = randomBytes(32);
    const { file, dir } = await keyed(k.toString('base64'), k);
    expect(restoreBackup(file, dir, '', { probe: true })).toMatchObject({ lockedAccounts: 0 });
    restoreBackup(file, dir);
    expect(readFileSync(join(dir, 'secret.key'), 'utf8')).toBe(k.toString('base64'));
  });
});

describe('Datenexport ist keine Sicherung', () => {
  it('Zurückspielen lehnt eine Datei aus „Daten exportieren“ ab, schon im Probelauf', () => {
    const dir = tmp('daten');
    writeFileSync(join(dir, 'db.json'), '{"alt":true}');
    const file = join(tmp('quelle'), 'export.json');
    writeFileSync(file, JSON.stringify({ ...seed(), exportedAt: '2026-12-10T10:00:00Z' }));
    expect(() => restoreBackup(file, dir, '', { probe: true })).toThrow(/Datenexport, keine Sicherung/);
    expect(() => restoreBackup(file, dir)).toThrow(/Datenexport/);
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{"alt":true}');
  });
});
