// Safari (iPad/iPhone) malt in <input type="search"> eine eigene Lupe – neben unserer Lupe am Feld wären es zwei.
import { describe, expect, it } from 'vitest';
import { sheet } from './sheet.ts';

const forms = sheet('forms.css');
const hidesNativeIcon = (css: string) =>
  /input\[type='search'\][^{]*\{[^}]*-webkit-appearance:\s*none/.test(css) &&
  /::-webkit-search-decoration[^{]*\{[^}]*-webkit-appearance:\s*none/.test(css);

describe('Suchfelder', () => {
  it('blenden Safaris eigene Lupe aus', () => expect(hidesNativeIcon(forms)).toBe(true));
  it('Gegenprobe: ohne Regel erkannt', () => expect(hidesNativeIcon('.field input { height: 48px; }')).toBe(false));
});
