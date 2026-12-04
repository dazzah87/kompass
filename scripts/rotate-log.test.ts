// Server-Protokoll wird beim (Neu-)Start des Dienstes begrenzt.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const run = (file: string, max: string) => spawnSync('bash', [join(import.meta.dirname, 'rotate-log.sh'), file, max], { encoding: 'utf8' });

describe('rotate-log.sh', () => {
  it('zu groß ⇒ wird zu .1 (altes .1 überschrieben), neue Datei entsteht beim Start', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pk-log-'));
    const f = join(dir, 'server.log');
    writeFileSync(`${f}.1`, 'ganz alt');
    writeFileSync(f, 'x'.repeat(200));
    const r = run(f, '100');
    expect(r.status).toBe(0);
    expect(existsSync(f)).toBe(false);
    expect(readFileSync(`${f}.1`, 'utf8')).toBe('x'.repeat(200));
  });
  it('klein genug oder nicht vorhanden ⇒ nichts passiert', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pk-log-'));
    const f = join(dir, 'server.log');
    writeFileSync(f, 'kurz');
    expect(run(f, '100').status).toBe(0);
    expect(readFileSync(f, 'utf8')).toBe('kurz');
    expect(run(join(dir, 'fehlt.log'), '100').status).toBe(0);
  });
});
