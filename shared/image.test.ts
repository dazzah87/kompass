import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, clampCrop, imageType, squareCrop } from './image';

const bytes = (...v: (number | string)[]) =>
  new Uint8Array(v.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])));

describe('imageType', () => {
  it('erkennt JPEG, PNG, WebP an den Magic Bytes', () => {
    expect(imageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpg');
    expect(imageType(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a))).toBe('png');
    expect(imageType(bytes('RIFF', 0, 0, 0, 0, 'WEBP'))).toBe('webp');
  });
  it('lehnt anderes ab (z. B. HTML/SVG mit Skript, leere Datei)', () => {
    expect(imageType(bytes('<svg onload=alert(1)>'))).toBeNull();
    expect(imageType(bytes('GIF89a'))).toBeNull();
    expect(imageType(new Uint8Array())).toBeNull();
  });
});

describe('squareCrop', () => {
  it('schneidet mittig quadratisch zu', () => {
    expect(squareCrop(4000, 3000)).toEqual({ sx: 500, sy: 0, size: 3000 });
    expect(squareCrop(1080, 1920)).toEqual({ sx: 0, sy: 420, size: 1080 });
    expect(squareCrop(500, 500)).toEqual({ sx: 0, sy: 0, size: 500 });
  });
});

describe('Zuschneiden mit Ausschnitt', () => {
  it('Vergrößern verkleinert das Quadrat um den Mittelpunkt', () => {
    expect(squareCrop(4000, 3000, { cx: 2000, cy: 1500, zoom: 2 })).toEqual({ sx: 1250, sy: 750, size: 1500 });
  });
  it('verschobener Ausschnitt bleibt im Bild (nie über den Rand)', () => {
    expect(squareCrop(4000, 3000, { cx: 0, cy: 0, zoom: 1 })).toEqual({ sx: 0, sy: 0, size: 3000 });
    expect(squareCrop(4000, 3000, { cx: 9999, cy: 9999, zoom: 2 })).toEqual({ sx: 2500, sy: 1500, size: 1500 });
  });
  it('Zoom wird auf 1 … MAX_ZOOM begrenzt, Unsinn ⇒ 1', () => {
    expect(clampCrop(1000, 1000, { cx: 500, cy: 500, zoom: 0.2 }).zoom).toBe(1);
    expect(clampCrop(1000, 1000, { cx: 500, cy: 500, zoom: 99 }).zoom).toBe(MAX_ZOOM);
    expect(clampCrop(1000, 1000, { cx: 500, cy: 500, zoom: NaN }).zoom).toBe(1);
  });
});
