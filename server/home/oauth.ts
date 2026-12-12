// Anmeldung bei Sonos und Home Connect (OAuth 2.0, Authorization Code). Zugangsdaten des eigenen Entwicklerzugangs
// kommen aus der .env (docs/HOME.md). Ablauf wie bei den Kalendern (server/sync/oauth.ts): state + Sitzung prüfen.
// Quellen: docs.sonos.com/docs/authorize · api-docs.home-connect.com/authorization
import { randomBytes } from 'node:crypto';
import type { HomeProvider } from '../../shared/home.ts';
import type { HomeLink } from '../schema.ts';

const CFG = {
  // Sonos: Zugangsdaten des Entwicklerzugangs als Basic-Auth, nicht im Formular
  sonos: { auth: 'https://api.sonos.com/login/v3/oauth', token: 'https://api.sonos.com/login/v3/oauth/access', scope: 'playback-control-all', basic: true, env: ['SONOS_CLIENT_ID', 'SONOS_CLIENT_SECRET'] },
  // Home Connect: nur lesen (Geräte erkennen, Zustand beobachten)
  homeconnect: { auth: 'https://api.home-connect.com/security/oauth/authorize', token: 'https://api.home-connect.com/security/oauth/token', scope: 'IdentifyAppliance Monitor', basic: false, env: ['HOMECONNECT_CLIENT_ID', 'HOMECONNECT_CLIENT_SECRET'] },
} as const;

/** Fehler eines Dienstes; `reconnect`: Zugang abgelaufen/entzogen ⇒ in den Einstellungen neu verbinden */
export class HomeError extends Error {
  readonly status: number;
  readonly reconnect: boolean;
  constructor(message: string, status = 502, reconnect = false) { super(message); this.status = status; this.reconnect = reconnect; }
}

const creds = (p: HomeProvider) => ({ id: process.env[CFG[p].env[0]] ?? '', secret: process.env[CFG[p].env[1]] ?? '' });
export const isConfigured = (p: HomeProvider) => Boolean(creds(p).id && creds(p).secret);

/** Rückkehr-Adresse – muss beim Dienst exakt so eingetragen sein. PUBLIC_URL (Tailscale-Adresse) hat Vorrang. */
export const redirectUri = (p: HomeProvider, origin: string) => `${(process.env.PUBLIC_URL || origin).replace(/\/$/, '')}/api/home/oauth/${p}/callback`;

interface Pending { provider: HomeProvider; sessionId: string; redirect: string; at: number }
const pending = new Map<string, Pending>();
const TEN_MIN = 10 * 60_000;

/** Anmelde-Adresse beim Dienst; merkt sich state für 10 Minuten (nur diese Sitzung darf abschließen) */
export function startUrl(p: HomeProvider, origin: string, sessionId: string): string {
  for (const [k, v] of pending) if (Date.now() - v.at > TEN_MIN) pending.delete(k);
  const state = randomBytes(24).toString('base64url');
  const redirect = redirectUri(p, origin);
  pending.set(state, { provider: p, sessionId, redirect, at: Date.now() });
  const q = new URLSearchParams({ client_id: creds(p).id, response_type: 'code', scope: CFG[p].scope, state, redirect_uri: redirect });
  return `${CFG[p].auth}?${q}`;
}

interface TokenResponse { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string }

async function tokenRequest(p: HomeProvider, params: Record<string, string>): Promise<HomeLink['secret']> {
  const { id, secret } = creds(p);
  const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' };
  if (CFG[p].basic) headers.Authorization = `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`;
  const body = new URLSearchParams(CFG[p].basic ? params : { client_id: id, client_secret: secret, ...params });
  const res = await fetch(CFG[p].token, { method: 'POST', headers, body, signal: AbortSignal.timeout(15_000) });
  const t = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !t.access_token) {
    const reconnect = t.error === 'invalid_grant' || res.status === 401;
    // Text des Dienstes nur ins Protokoll (gekürzt), in der App ein fester Hinweis
    if (!reconnect) console.warn(`[home] ${p}: Anmeldung fehlgeschlagen (${String(t.error_description ?? t.error ?? res.status).slice(0, 120)})`);
    throw new HomeError(reconnect ? 'Zugang abgelaufen – bitte in den Einstellungen neu verbinden' : 'Anmeldung beim Dienst fehlgeschlagen – bitte erneut versuchen', reconnect ? 401 : 502, reconnect);
  }
  return { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + (t.expires_in ?? 3600) * 1000 };
}

/** Rückkehr vom Dienst: state und Sitzung prüfen, Code gegen Tokens tauschen */
export async function finish(p: HomeProvider, code: string, state: string, sessionId: string): Promise<HomeLink['secret']> {
  const s = pending.get(state);
  pending.delete(state);
  if (!s || s.provider !== p || s.sessionId !== sessionId || Date.now() - s.at > TEN_MIN) throw new HomeError('Anmeldung abgelaufen – bitte erneut versuchen', 400);
  return tokenRequest(p, { grant_type: 'authorization_code', code, redirect_uri: s.redirect });
}

/** Access-Token erneuern; ein neuer Refresh-Token ersetzt den alten, sonst bleibt er */
export async function refresh(p: HomeProvider, link: HomeLink): Promise<void> {
  if (!link.secret.refreshToken) throw new HomeError('Zugang abgelaufen – bitte in den Einstellungen neu verbinden', 401, true);
  const t = await tokenRequest(p, { grant_type: 'refresh_token', refresh_token: link.secret.refreshToken });
  link.secret = { ...link.secret, accessToken: t.accessToken, refreshToken: t.refreshToken ?? link.secret.refreshToken, expiresAt: t.expiresAt };
}
