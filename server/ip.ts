// Ist eine IP-Adresse privat/intern (darf nie Ziel eines Kalender-Abrufs sein)?
// Arbeitet auf Bytes statt auf Text, damit keine Schreibweise den Schutz umgeht
// (z. B. ::ffff:7f00:1 = 127.0.0.1, so schreibt der URL-Parser IPv4-in-IPv6 um).
import { isIP } from 'node:net';

type V4 = [number, number, number, number];

function privateV4([a, b, c]: V4): boolean {
  return a === 0 || a === 10 || a === 127 || a >= 224 || // "dieses Netz", privat, Loopback, Multicast/Reserviert/Broadcast
    (a === 100 && b >= 64 && b <= 127) || // CGNAT / Tailscale
    (a === 169 && b === 254) || // Link-Local, Cloud-Metadaten
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) || // IETF-Protokolle
    (a === 198 && (b === 18 || b === 19)); // Benchmark-Netz
}

/** IPv6 als 16 Bytes; null bei Unsinn. Versteht "::", eingebettetes a.b.c.d und Zonen (%eth0). */
export function v6Bytes(ip: string): number[] | null {
  let s = ip.toLowerCase().split('%')[0];
  if (isIP(s) !== 6) return null;
  let tail: number[] = [];
  const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (dotted) { tail = dotted[1].split('.').map(Number); s = `${s.slice(0, -dotted[1].length)}0:0`; }
  const [head, rest] = s.split('::');
  const h = head ? head.split(':') : [];
  const r = rest ? rest.split(':') : [];
  const groups = [...h, ...Array(rest === undefined ? 0 : 8 - h.length - r.length).fill('0'), ...r].map((g) => parseInt(g, 16));
  if (groups.length !== 8) return null;
  const bytes = groups.flatMap((g) => [g >> 8, g & 255]);
  if (tail.length) bytes.splice(12, 4, ...tail);
  return bytes;
}

const zero = (b: number[], from: number, to: number) => b.slice(from, to).every((x) => x === 0);

/** In IPv6 eingebettete IPv4 (mapped, compatible, NAT64, 6to4, Teredo) – sonst null */
function embeddedV4(b: number[]): V4 | null {
  const last = [b[12], b[13], b[14], b[15]] as V4;
  if (zero(b, 0, 10) && b[10] === 0xff && b[11] === 0xff) return last; // ::ffff:a.b.c.d
  if (zero(b, 0, 12)) return last; // ::a.b.c.d (veraltet), auch :: und ::1
  if (b[0] === 0 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b) return last; // NAT64 64:ff9b::/96 und 64:ff9b:1::/48
  if (b[0] === 0x20 && b[1] === 0x02) return [b[2], b[3], b[4], b[5]]; // 6to4 2002::/16
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0 && b[3] === 0) return last.map((x) => x ^ 0xff) as V4; // Teredo
  return null;
}

export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip.split('.').map(Number) as V4);
  const b = v6Bytes(ip);
  if (!b) return true; // unbekannt -> sicherheitshalber blockieren
  const v4 = embeddedV4(b);
  if (v4) return privateV4(v4);
  return (b[0] & 0xfe) === 0xfc || // fc00::/7 Unique Local
    (b[0] === 0xfe && (b[1] & 0xc0) === 0x80) || // fe80::/10 Link-Local
    (b[0] === 0xfe && (b[1] & 0xc0) === 0xc0) || // fec0::/10 Site-Local (veraltet)
    b[0] === 0xff; // Multicast
}
