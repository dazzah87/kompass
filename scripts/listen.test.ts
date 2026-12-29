// Spracherkennung (scripts/listen.py): unklare Stellen dürfen das Mithören nicht aufhalten. Whisper ist nachgestellt,
// gebraucht wird nur python3 ohne Pakete.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

/** Ruft recognize() mit nachgestelltem Modell auf: gibt den Text und die Einstellungen zurück, die das Modell bekam */
function recognize(segments: { text: string; compression_ratio: number }[], hint = '') {
  const code = `
import json, sys, types
for name in ("av", "numpy", "faster_whisper"):
    sys.modules[name] = types.ModuleType(name)
sys.modules["numpy"].ndarray = object
sys.modules["faster_whisper"].WhisperModel = object
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
import listen
got = {}
class Model:
    def transcribe(self, audio, **options):
        got.update(options)
        return [types.SimpleNamespace(**s) for s in json.loads(sys.argv[2])], None
text = listen.recognize(Model(), None, sys.argv[3])
print(json.dumps({"text": text, "options": got}))
`;
  const r = spawnSync('python3', ['-c', code, resolve('scripts'), JSON.stringify(segments), hint], { encoding: 'utf8' });
  expect(r.stderr).toBe('');
  return JSON.parse(r.stdout) as { text: string; options: Record<string, unknown> };
}

it('höchstens zwei Versuche je Stück und begrenzte Länge – sonst hängt die Erkennung und Radio geht verloren', () => {
  const { options } = recognize([{ text: ' Guten Tag.', compression_ratio: 1 }]);
  expect(options.temperature).toEqual([0, 0.2]);
  expect(options.best_of).toBe(2);
  expect(options.max_new_tokens).toBe(128);
});

it('Text, der sich nur noch wiederholt, fällt weg; der Rest bleibt', () => {
  const loop = { text: 'Kodem, '.repeat(40), compression_ratio: 15.6 };
  expect(recognize([{ text: ' Die Polizei', compression_ratio: 1.1 }, loop, { text: ' ermittelt. ', compression_ratio: 1 }]).text).toBe(
    'Die Polizei ermittelt.',
  );
  expect(recognize([loop]).text).toBe('');
});

it('Spickzettel geht mit, ein leerer nicht', () => {
  expect(recognize([], 'Kuba, Tegel').options.hotwords).toBe('Kuba, Tegel');
  expect(recognize([]).options.hotwords).toBeNull();
});
