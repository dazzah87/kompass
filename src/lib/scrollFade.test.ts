import { describe, expect, it } from 'vitest';
import { hasMoreBelow } from './scrollFade';

describe('hasMoreBelow', () => {
  it('passt alles hinein: kein Hinweis', () => expect(hasMoreBelow(0, 400, 400)).toBe(false));
  it('Inhalt höher als die Fläche: Hinweis', () => expect(hasMoreBelow(0, 400, 520)).toBe(true));
  it('ganz nach unten gescrollt: kein Hinweis mehr (auch mit Rundung)', () => {
    expect(hasMoreBelow(120, 400, 520)).toBe(false);
    expect(hasMoreBelow(119.5, 400, 520)).toBe(false);
  });
});
