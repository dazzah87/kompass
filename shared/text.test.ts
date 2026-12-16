import { describe, expect, it } from 'vitest';
import { cleanText, decodeEntities, fold } from './text';

describe('cleanText', () => {
  it('entfernt Steuerzeichen und Schreibrichtungs-Tricks', () => {
    expect(cleanText('Nutzer\u202e1gpj.exe', 50)).toBe('Nutzer1gpj.exe');
    expect(cleanText('\u0000A\u0007B\u007fC\u200f\u2066D\u2069', 50)).toBe('ABCD');
  });
  it('lässt normale Texte, Umlaute und Emoji-Folgen unverändert', () => {
    for (const s of ['Müll rausbringen', '👨‍👩‍👧 Familie', '🏳️‍🌈', 'Café ☕ 10:00–11:00', 'Ölwechsel ß']) expect(cleanText(s, 100)).toBe(s);
  });
  it('einzeilig: Umbrüche werden Leerzeichen; mehrzeilig bleiben sie', () => {
    expect(cleanText(' a\r\nb\tc ', 50)).toBe('a b c');
    expect(cleanText('a\r\nb\rc', 50, true)).toBe('a\nb\nc');
  });
  it('kürzt nach Zeichen, ohne Emoji zu halbieren', () => {
    const r = cleanText('😀'.repeat(10), 3);
    expect([...r]).toHaveLength(3);
    expect(r).toBe('😀😀😀');
    expect(r.isWellFormed()).toBe(true);
  });
  it('kein String ⇒ leer', () => {
    for (const v of [null, undefined, 42, {}, [], true]) expect(cleanText(v, 10)).toBe('');
  });
  it('Zufallseingaben: Ergebnis ist immer gültig, gekürzt und ohne Steuerzeichen', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let i = 0; i < 2000; i++) {
      const s = Array.from({ length: Math.floor(rnd() * 40) }, () => String.fromCodePoint(Math.floor(rnd() * 0x2100))).join('');
      const max = 1 + Math.floor(rnd() * 20);
      const r = cleanText(s, max);
      expect([...r].length).toBeLessThanOrEqual(max);
      // eslint-disable-next-line no-control-regex
      expect(r).not.toMatch(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/);
      expect(r.isWellFormed()).toBe(true);
    }
  });
});

describe('fold', () => {
  it('klein, ohne Akzente, ß als ss', () => {
    expect(fold('Fußball')).toBe('fussball');
    expect(fold('Ärzte')).toBe('arzte');
    expect(fold('STRASSE')).toBe(fold('Straße'));
  });
});

describe('decodeEntities', () => {
  it('benannte und nummerierte Entities', () => {
    expect(decodeEntities('A &amp; B &lt;c&gt; &quot;d&quot; &apos;e&#39; &#x2013;&nbsp;f')).toBe(
      'A & B <c> "d" \'e\' –\u00a0f'.replace('\u00a0', ' '),
    );
  });
  it('unbekannte und ungültige bleiben stehen', () => {
    expect(decodeEntities('&copy; &#x110000; &#0; & x')).toBe('&copy; &#x110000; &#0; & x');
  });
});
