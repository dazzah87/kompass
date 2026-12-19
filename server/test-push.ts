// Nur fuer Tests: ein nachgebildetes Geraet (Schluessel wie im Browser) und Entschluesseln wie dort (RFC 8291).
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';

/** Ein „Geraet“: Schluesselpaar wie im Browser */
export function phone(endpoint = `https://web.push.apple.com/${randomBytes(8).toString('hex')}`) {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return { ecdh, auth, sub: { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } };
}

/** Entschluesseln wie der Browser (RFC 8291) */
export function decrypt(body: Buffer, p: ReturnType<typeof phone>) {
  const salt = body.subarray(0, 16);
  const idlen = body[20] ?? 0;
  const asPublic = body.subarray(21, 21 + idlen);
  const data = body.subarray(21 + idlen);
  const h = (s: Buffer, k: Buffer, info: string | Buffer, n: number) => Buffer.from(hkdfSync('sha256', k, s, info, n));
  const ikm = h(
    p.auth,
    p.ecdh.computeSecret(asPublic),
    Buffer.concat([Buffer.from('WebPush: info\0'), p.ecdh.getPublicKey(), asPublic]),
    32,
  );
  const d = createDecipheriv(
    'aes-128-gcm',
    h(salt, ikm, 'Content-Encoding: aes128gcm\0', 16),
    h(salt, ikm, 'Content-Encoding: nonce\0', 12),
  );
  d.setAuthTag(data.subarray(-16));
  const plain = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  if (plain.at(-1) !== 2) throw new Error('Kein letzter Datensatz');
  return JSON.parse(plain.subarray(0, -1).toString());
}
