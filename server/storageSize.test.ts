import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { seed } from './schema.ts';
import { folderBytes, measureParts } from './storageSize.ts';
import { testApp } from './test-utils';

describe('Größe der Datenbank', () => {
  it('misst jeden Teil, größte zuerst, mit Anzahl bei Listen und Objekten', () => {
    const db = seed();
    db.events = Array.from({ length: 50 }, (_, i) => ({ id: `e${i}`, title: 'Termin mit etwas Text' }) as never);
    const parts = measureParts(db);
    expect(parts[0]).toMatchObject({ key: 'events', count: 50 });
    expect(parts[0]!.bytes).toBe(Buffer.byteLength(JSON.stringify(db.events)));
    expect(parts.find((p) => p.key === 'remindersCheckedAt')).toMatchObject({ count: null });
    expect(parts.map((p) => p.bytes)).toEqual([...parts.map((p) => p.bytes)].sort((a, b) => b - a));
  });
  it('Ordnergröße: Dateien zusammen, fehlender Ordner = 0', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kompass-groesse-'));
    writeFileSync(join(dir, 'a'), 'x'.repeat(100));
    writeFileSync(join(dir, 'b'), 'y'.repeat(23));
    mkdirSync(join(dir, 'unter'));
    expect(folderBytes(dir)).toBe(123);
    expect(folderBytes(join(dir, 'gibt-es-nicht'))).toBe(0);
  });
  it('GET /admin/status liefert die Größe', async () => {
    const t = testApp();
    const admin = await t.setupAdmin();
    const r = await t.call('GET', '/admin/status', { cookie: admin });
    expect(r.status).toBe(200);
    expect(r.json.storage.parts.length).toBeGreaterThan(10);
    expect(typeof r.json.storage.dbBytes).toBe('number');
  });
});
