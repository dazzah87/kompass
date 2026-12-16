// Safari (iPad/iPhone) malt in <input type="search"> eine eigene Lupe – neben unserer Lupe am Feld wären es zwei.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const forms = readFileSync(new URL('./forms.css', import.meta.url), 'utf8');
const hidesNativeIcon = (css: string) =>
  /input\[type='search'\][^{]*\{[^}]*-webkit-appearance:\s*none/.test(css) &&
  /::-webkit-search-decoration[^{]*\{[^}]*-webkit-appearance:\s*none/.test(css);

describe('Suchfelder', () => {
  it('blenden Safaris eigene Lupe aus', () => expect(hidesNativeIcon(forms)).toBe(true));
  it('Gegenprobe: ohne Regel erkannt', () => expect(hidesNativeIcon('.field input { height: 48px; }')).toBe(false));
});
