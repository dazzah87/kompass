// Piper starten: neue Fassung (OHF-Voice/piper1-gpl, Python-Umgebung) vor dem alten Programm, Text über stdin.
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PIPER_VOICE, piperCommand, piperEngine } from './ttsEngines.ts';

function dir() {
  const d = mkdtempSync(join(tmpdir(), 'kompass-piper1-'));
  mkdirSync(join(d, 'voices'));
  writeFileSync(join(d, 'voices', `${PIPER_VOICE}.onnx`), 'x');
  return d;
}
/** Nachgestelltes Programm: merkt sich Aufruf und Umgebung, schreibt den gelesenen Text nach -f */
function fake(file: string, d: string) {
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(
    file,
    `#!/usr/bin/env bash\necho "$* | $PYTHONDONTWRITEBYTECODE" > "${d}/call"\nwhile [ $# -gt 0 ]; do [ "$1" = -f ] && out="$2"; shift; done\ncat > "$out"\n`,
  );
  chmodSync(file, 0o755);
}

describe('Piper starten (server/addons/tts/ttsEngines.ts)', () => {
  it('neue Fassung: Python-Umgebung mit „-m piper_tts“, ohne Zwischendateien, Text über stdin', async () => {
    const d = dir();
    fake(join(d, 'venv', 'bin', 'python'), d);
    fake(join(d, 'piper', 'piper'), d); // altes Programm daneben wird nicht mehr genommen
    expect(piperCommand(d)?.args).toEqual(['-m', 'piper_tts']);
    const e = piperEngine(d);
    expect(e.ready()).toBe(true);
    const out = join(d, 'a.wav');
    await e.make('Hallo', out);
    expect(readFileSync(out, 'utf8')).toBe('Hallo\n');
    const call = readFileSync(join(d, 'call'), 'utf8');
    expect(call).toMatch(/^-m piper_tts -m \S+de_DE-eva_k-x_low\.onnx -f \S+a\.wav --length_scale 1\.1 \| 1$/m);
  });
  it('bis das Update die neue Fassung eingerichtet hat: altes Programm mit -q', () => {
    const d = dir();
    fake(join(d, 'piper', 'piper'), d);
    expect(piperCommand(d)).toEqual({ bin: join(d, 'piper', 'piper'), args: ['-q'] });
    expect(piperEngine(d).ready()).toBe(true);
  });
  it('nichts eingerichtet ⇒ nicht bereit', () => {
    const d = dir();
    expect(piperCommand(d)).toBeNull();
    expect(piperEngine(d).ready()).toBe(false);
  });
});
