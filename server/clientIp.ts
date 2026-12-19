// Client-Adresse hinter dem eigenen Proxy und IP-Schlüssel für die Bremse (IPv6 je /64).
import type { Context } from 'hono';
import { getConnInfo } from '@hono/node-server/conninfo';
import { isPrivateIp } from './ip.ts';

/** Der vom EIGENEN Proxy angehaengte (letzte) Eintrag ist vertrauenswuerdig, fruehere kann der Client faelschen. */
export function pickForwardedIp(header: string | undefined): string | undefined {
  const parts = (header ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  return parts[parts.length - 1];
}

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1', 'unknown'];

/** IPv6: ein Anschluss hat ein ganzes /64 – gezählt wird je /64, sonst bekäme jede Adresse frische Versuche.
 *  Private Adressen (fc00::/7, z. B. Tailscale fd7a:115c:a1e0::/48) teilen sich ein /64 über viele Geräte: je Adresse zählen. */
export function ipKey(ip: string): string {
  if (!ip.includes(':') || ip.startsWith('::ffff:')) return ip;
  if (/^f[cd][0-9a-f]{2}:/i.test(ip)) return ip.toLowerCase();
  const [head = '', tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = ip.includes('::') ? [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return `${full
    .slice(0, 4)
    .map((x) => x.toLowerCase().replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}
export const isLocal = (ip: string) => LOOPBACK.includes(ip);

/** Client-Adresse. X-Forwarded-For gilt nur, wenn die Verbindung von einem Proxy kommt: localhost (z. B.
 *  `tailscale serve`, Caddy) oder mit TRUST_PROXY=1 auch aus dem eigenen Netz – nie von irgendwem. */
export function clientIp(c: Context): string {
  let peer = 'unknown';
  try {
    peer = getConnInfo(c).remote.address ?? 'unknown';
  } catch {
    /* ohne Socket (Tests) */
  }
  const fwd = pickForwardedIp(c.req.header('x-forwarded-for'));
  if (fwd && (isLocal(peer) || (process.env.TRUST_PROXY === '1' && isPrivateIp(peer)))) return fwd;
  return peer;
}
