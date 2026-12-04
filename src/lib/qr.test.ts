import { describe, expect, it } from 'vitest';
import { qrPath } from './qr';

describe('qrPath', () => {
  it('erzeugt einen gültigen QR-Code (Suchmuster in drei Ecken)', () => {
    const { size, d } = qrPath('https://kompass.example.ts.net');
    expect(size).toBeGreaterThanOrEqual(21);
    expect((size - 17) % 4).toBe(0); // QR-Größen: 21, 25, 29, …
    // Suchmuster: obere Reihe 7 dunkle Module in den Ecken oben links/oben rechts, unten links
    for (let i = 0; i < 7; i++) {
      expect(d).toContain(`M${i} 0h1v1h-1z`);
      expect(d).toContain(`M${size - 7 + i} 0h1v1h-1z`);
      expect(d).toContain(`M${i} ${size - 1}h1v1h-1z`);
    }
    expect(d).not.toContain('M7 0h1'); // Trennstreifen hell
    expect(qrPath('https://kompass.example.ts.net').d).toBe(d); // gleich bleibend
  });
});
