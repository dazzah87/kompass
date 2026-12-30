import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { globSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { childEnv } from './childEnv.ts';

afterEach(() => vi.unstubAllEnvs());

it('Hilfsprogramme starten, sehen aber keine Geheimnisse des Servers', () => {
  vi.stubEnv('BACKUP_PASSWORD', 'streng-geheim');
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'streng-geheim');
  const r = spawnSync('env', { env: childEnv(), encoding: 'utf8' });
  expect(r.status).toBe(0);
  expect(r.stdout).toContain('PATH=');
  expect(r.stdout).not.toContain('streng-geheim');
});

it('jeder Start eines Hilfsprogramms in den Zusätzen nutzt diese Umgebung', () => {
  const starts = globSync('server/addons/**/*.ts')
    .filter((f) => !f.endsWith('.test.ts'))
    .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/[^\w.]spawn\([^;]*?\}\)/g)].map((m) => ({ f, code: m[0] })));
  expect(starts.length).toBeGreaterThanOrEqual(2); // Vorlesen, „Kurz gemeldet“ (Mithören und Sinn-Vergleich über news/child.ts)
  expect(starts.filter((s) => !s.code.includes('childEnv()'))).toEqual([]);
});
