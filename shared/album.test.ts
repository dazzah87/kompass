import { describe, expect, it } from 'vitest';
import { MAX_ALBUM, SLIDE_MS, cleanAlbumIds, photoHour, slideIndex } from './album';

describe('Familienfotos', () => {
  it('säubert die Liste: nur gültige Kennungen, ohne Doppelte, höchstens MAX_ALBUM', () => {
    expect(cleanAlbumIds(['abc123def456', 'abc123def456', '../etc', 'ABC123', 7, 'x'])).toEqual(['abc123def456']);
    expect(cleanAlbumIds('abc123def456')).toEqual([]);
    expect(cleanAlbumIds(Array.from({ length: 60 }, (_, i) => `foto${String(i).padStart(4, '0')}`))).toHaveLength(MAX_ALBUM);
  });

  it('zeigt Fotos nur in der ersten Stunde der Ruhezeit', () => {
    const q = { from: 22, to: 6 };
    expect(photoHour(21, q)).toBe(false);
    expect(photoHour(22, q)).toBe(true);
    expect(photoHour(23, q)).toBe(false);
    expect(photoHour(3, q)).toBe(false);
    expect(photoHour(0, { from: 0, to: 6 })).toBe(true);
    expect(photoHour(22, { from: 22, to: 22 })).toBe(false); // Ruhezeit aus
  });

  it('wechselt jede Minute reihum und beginnt jede Nacht woanders', () => {
    expect(slideIndex(0, 5, 0)).toBe(-1);
    expect(slideIndex(3, 0, 0)).toBe(0);
    expect(slideIndex(3, 0, SLIDE_MS - 1)).toBe(0);
    expect(slideIndex(3, 0, SLIDE_MS)).toBe(1);
    expect(slideIndex(3, 0, 3 * SLIDE_MS)).toBe(0);
    expect(slideIndex(3, 1, 0)).toBe(1);
    expect(slideIndex(3, -1, -5)).toBe(2);
  });
});
