import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { readSecret } from './cliPrompt';

describe('readSecret', () => {
  it('liest ohne Terminal die erste Zeile (z. B. aus einer Pipe) und gibt nichts davon aus', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    let shown = '';
    output.on('data', (d: Buffer) => {
      shown += d.toString();
    });
    const p = readSecret('Neues Passwort: ', input, output);
    input.end('geheim-passwort-1\nzweite Zeile\n');
    expect(await p).toBe('geheim-passwort-1');
    expect(shown).not.toContain('geheim');
  });

  it('leere Eingabe ⇒ leerer Text', async () => {
    const input = new PassThrough();
    const p = readSecret('x', input, new PassThrough());
    input.end();
    expect(await p).toBe('');
  });
});
