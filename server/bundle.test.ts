import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pack, packParts, unpack, writePhotos } from './bundle.ts';
import { decrypt, encryptToFile } from './offsiteCrypto.ts';
import { readFileSync } from 'node:fs';

const tmp = () => mkdtempSync(join(tmpdir(), 'pk-bundle-'));

describe('Sicherung mit Fotos', () => {
  it('in Stücken: je Foto ein Stück, nie alles auf einmal; Ergebnis ist dasselbe JSON wie früher', () => {
    const dir = tmp();
    mkdirSync(join(dir, 'photos'));
    const big = Buffer.alloc(300_000, 7);
    for (const n of ['a', 'b', 'c']) writeFileSync(join(dir, 'photos', `album-${n}.jpg`), big);
    const parts = [...packParts('{"version":1}', join(dir, 'photos'), 'k1')];
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThan(big.length * 1.4); // höchstens ein Foto (Base64)
    const photos = Object.fromEntries(['a', 'b', 'c'].map((n) => [`album-${n}.jpg`, big.toString('base64')]));
    expect(Buffer.concat(parts).toString()).toBe(
      JSON.stringify({ kind: 'kompass-sicherung', version: 1, db: '{"version":1}', photos, key: 'k1' }),
    );
    expect(pack('{"a":"\u2028"}', join(dir, 'fehlt'))).toBe(
      JSON.stringify({ kind: 'kompass-sicherung', version: 1, db: '{"a":"\u2028"}', photos: {} }),
    );
  });
  it('Stück für Stück verschlüsselt in eine Datei: entschlüsselt genau der Inhalt', async () => {
    const dir = tmp();
    const parts = [Buffer.from('{"kind":'), Buffer.alloc(100_000, 65), Buffer.from('}')];
    await encryptToFile(parts, 'ein langes Passwort', join(dir, 'x.enc'));
    expect(decrypt(readFileSync(join(dir, 'x.enc')), 'ein langes Passwort')).toEqual(Buffer.concat(parts));
    expect(() => decrypt(readFileSync(join(dir, 'x.enc')), 'falsches Passwort!!')).toThrow(/Falsches Passwort/);
  });
  it('packt db.json und Fotos zusammen; fremde Dateien im Foto-Ordner bleiben draußen', () => {
    const dir = tmp();
    mkdirSync(join(dir, 'photos'));
    writeFileSync(join(dir, 'photos', 'm1.png'), Buffer.from([1, 2, 3]));
    writeFileSync(join(dir, 'photos', '.DS_Store'), 'x');
    const b = unpack(pack('{"version":1}', join(dir, 'photos')));
    expect(b.db).toBe('{"version":1}');
    expect(Object.keys(b.photos)).toEqual(['m1.png']);
    expect(Buffer.from(b.photos['m1.png'] ?? '', 'base64')).toEqual(Buffer.from([1, 2, 3]));
  });
  it('ohne Foto-Ordner und bei alten Sicherungen (nur db.json) klappt es auch', () => {
    expect(unpack(pack('{"a":1}', join(tmp(), 'fehlt'))).photos).toEqual({});
    expect(unpack('{"version":3,"members":[]}')).toEqual({ db: '{"version":3,"members":[]}', photos: {} });
    expect(unpack('kaputt').db).toBe('kaputt'); // Prüfung „gültig?“ macht restore.ts
  });
  it('Dateinamen wie ../ werden beim Zurückspielen nie geschrieben', () => {
    const evil = JSON.stringify({ kind: 'kompass-sicherung', version: 1, db: '{}', photos: { '../db.json': 'AA==', 'm1.jpg': 'AQI=' } });
    const b = unpack(evil);
    expect(Object.keys(b.photos)).toEqual(['m1.jpg']);
    const dir = tmp();
    expect(writePhotos({ ...b.photos, '../x.jpg': 'AA==' }, join(dir, 'photos'))).toBe(1);
    expect(readdirSync(dir)).toEqual(['photos']);
  });
});
