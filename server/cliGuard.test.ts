// Passwort zurücksetzen bei laufendem Server: bricht ab, statt dass der Server das neue Passwort still überschreibt.
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const run = (env: Record<string, string>) => new Promise<{ code: number | null; err: string }>((done) => {
  const p = execFile(process.execPath, [join(import.meta.dirname, 'cli.ts'), 'nutzer1'], { env: { ...process.env, ...env }, timeout: 10_000 },
    (e, _out, err) => done({ code: e ? (e as { code?: number }).code ?? 1 : 0, err }));
  p.stdin?.end();
});

it('reset-password: Kompass läuft noch ⇒ Abbruch mit Hinweis, nichts geändert', async () => {
  const server = createServer((_q, r) => r.end('{"ok":true}')).listen(0);
  await new Promise((r) => server.once('listening', r));
  const port = String((server.address() as { port: number }).port);
  try {
    const r = await run({ PORT: port, DATA_DIR: mkdtempSync(join(tmpdir(), 'kompass-cli-')) });
    expect(r.code).toBe(1);
    expect(r.err).toContain('Kompass läuft noch');
  } finally { server.close(); }
});

it('reset-password: Server hängt (antwortet nicht) ⇒ trotzdem Abbruch statt Überschreiben', async () => {
  const server = createServer(() => { /* nie antworten */ }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const port = String((server.address() as { port: number }).port);
  try {
    const r = await run({ PORT: port, HOST: '127.0.0.1', DATA_DIR: mkdtempSync(join(tmpdir(), 'kompass-cli-')) });
    expect(r.code).toBe(1);
    expect(r.err).toContain('Kompass läuft noch');
  } finally { server.closeAllConnections(); server.close(); }
});

it('Prüfadressen folgen HOST wie beim Dienst', async () => {
  const { probeHosts } = await import('./cliGuard.ts');
  expect(probeHosts(undefined)).toEqual(['127.0.0.1', '::1']);
  expect(probeHosts('0.0.0.0')).toEqual(['127.0.0.1', '::1']);
  expect(probeHosts('100.64.0.5')).toEqual(['100.64.0.5']);
});
