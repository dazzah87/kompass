// Prueft die Push-Verschluesselung gegen das offizielle Beispiel aus RFC 8291 (Abschnitt 5 / Anhang A) und VAPID per Signaturpruefung.
import { createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { b64u, encrypt, fromB64u, generateVapidKeys, vapidHeader } from './crypto.ts';

const RFC = {
  plaintext: 'V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  header: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  ciphertext: '8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ',
};

describe('Web-Push-Verschluesselung (RFC 8291)', () => {
  it('ergibt exakt das Beispiel aus dem Standard', () => {
    const out = encrypt(fromB64u(RFC.plaintext), fromB64u(RFC.uaPublic), fromB64u(RFC.auth), {
      salt: fromB64u(RFC.salt),
      senderPrivateKey: fromB64u(RFC.asPrivate),
    });
    const header = fromB64u(RFC.header);
    expect(b64u(out.subarray(0, header.length))).toBe(RFC.header);
    expect(b64u(out.subarray(header.length))).toBe(RFC.ciphertext);
  });

  it('nutzt sonst jedes Mal neues Salt und neuen Absender-Schluessel', () => {
    const a = encrypt(Buffer.from('x'), fromB64u(RFC.uaPublic), fromB64u(RFC.auth));
    const b = encrypt(Buffer.from('x'), fromB64u(RFC.uaPublic), fromB64u(RFC.auth));
    expect(a.subarray(0, 16).equals(b.subarray(0, 16))).toBe(false);
    expect(a.subarray(21, 86).equals(b.subarray(21, 86))).toBe(false);
  });
});

describe('VAPID', () => {
  it('signiert ein gueltiges ES256-Token fuer den Push-Dienst', () => {
    const keys = generateVapidKeys();
    expect(fromB64u(keys.publicKey)).toHaveLength(65);
    const now = Date.UTC(2026, 0, 1);
    const h = vapidHeader('https://web.push.apple.com/abc?x=1', keys, 'https://example.org', now);
    const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h)!;
    expect(k).toBe(keys.publicKey);
    const [head = '', claims = '', sig = ''] = token!.split('.');
    expect(JSON.parse(fromB64u(claims).toString())).toEqual({
      aud: 'https://web.push.apple.com',
      exp: now / 1000 + 43200,
      sub: 'https://example.org',
    });
    const pub = fromB64u(keys.publicKey);
    const key = createPublicKey({
      format: 'jwk',
      key: { kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) },
    });
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, fromB64u(sig))).toBe(true);
    expect(verify('sha256', Buffer.from(`${head}.x${claims}`), { key, dsaEncoding: 'ieee-p1363' }, fromB64u(sig))).toBe(false);
  });
});
