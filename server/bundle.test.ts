import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pack, unpack, writePhotos } from './bundle.ts';

const tmp = () => mkdtempSync(join(tmpdir(), 'pk-bundle-'));

describe('Sicherung mit Fotos', () => {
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
