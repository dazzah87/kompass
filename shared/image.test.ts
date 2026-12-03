import { describe, expect, it } from 'vitest';
import { imageType, squareCrop } from './image';

const bytes = (...v: (number | string)[]) => new Uint8Array(v.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])));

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
