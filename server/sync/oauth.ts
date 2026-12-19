// OAuth 2.0 (Authorization Code + PKCE) fuer Google und Microsoft. Zugangsdaten kommen aus der .env.
import { createHash, randomBytes } from 'node:crypto';
import type { SyncAccountPrivate } from '../../shared/types.ts';
import { SyncError } from './adapter.ts';

export type OAuthProvider = 'google' | 'microsoft';

const CFG = {
  google: {
    auth: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scope: 'openid email https://www.googleapis.com/auth/calendar',
    extra: { access_type: 'offline', prompt: 'consent' } as Record<string, string>,
    env: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  },
  microsoft: {
    // "common": private Konten (Outlook.com/Hotmail) UND Microsoft 365
    auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'openid email offline_access User.Read Calendars.ReadWrite',
    extra: { response_mode: 'query', prompt: 'select_account' } as Record<string, string>,
    env: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
  },
} as const;

const creds = (p: OAuthProvider) => ({ id: process.env[CFG[p].env[0]] ?? '', secret: process.env[CFG[p].env[1]] ?? '' });
export const isConfigured = (p: OAuthProvider) => Boolean(creds(p).id && creds(p).secret);
export const isOAuthProvider = (p: string): p is OAuthProvider => p === 'google' || p === 'microsoft';

/** Diese Adresse muss bei Google/Microsoft exakt so eingetragen sein. PUBLIC_URL (z. B. Tailscale-Adresse) hat Vorrang. */
export const redirectUri = (p: OAuthProvider, origin: string) =>
  `${(process.env.PUBLIC_URL || origin).replace(/\/$/, '')}/api/sync/oauth/${p}/callback`;

/** `sessionId`: nur die Sitzung, die das Verbinden gestartet hat, darf es abschließen (sonst ließe sich ein fremdes
 *  Konto per weitergeleitetem Rückkehr-Link unterschieben). */
interface Pending {
  provider: OAuthProvider;
  memberId: string | null;
  sessionId: string;
  verifier: string;
  redirect: string;
  at: number;
}
const pending = new Map<string, Pending>();
const b64url = (b: Buffer) => b.toString('base64url');

/** Anmelde-Adresse beim Anbieter; merkt sich state + PKCE-Verifier fuer 10 Minuten. */
export function startUrl(p: OAuthProvider, origin: string, memberId: string | null, sessionId: string): string {
  for (const [k, v] of pending) if (Date.now() - v.at > 10 * 60_000) pending.delete(k);
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(48));
  const redirect = redirectUri(p, origin);
  pending.set(state, { provider: p, memberId, sessionId, verifier, redirect, at: Date.now() });
  const q = new URLSearchParams({
    client_id: creds(p).id,
    redirect_uri: redirect,
    response_type: 'code',
    scope: CFG[p].scope,
    state,
    code_challenge: b64url(createHash('sha256').update(verifier).digest()),
    code_challenge_method: 'S256',
    ...CFG[p].extra,
  });
  return `${CFG[p].auth}?${q}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  id_token?: string;
  error?: string;
  error_description?: string;
}

async function tokenRequest(p: OAuthProvider, params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(CFG[p].token, {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: creds(p).id, client_secret: creds(p).secret, ...params }),
  });
  const data = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !data.access_token) {
    const reconnect = data.error === 'invalid_grant';
    throw new SyncError(
      reconnect ? 'Zugang abgelaufen – bitte Konto neu verbinden' : (data.error_description ?? 'Anmeldung fehlgeschlagen'),
      res.status,
      reconnect,
    );
  }
  return data;
}

/** E-Mail aus dem ID-Token (kommt direkt vom Anbieter ueber TLS, daher ohne Signaturpruefung lesbar) */
export function emailFromIdToken(idToken?: string): string {
  try {
    const claims = JSON.parse(Buffer.from(idToken?.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<
      string,
      string | undefined
    >;
    return claims.email ?? claims.preferred_username ?? '';
  } catch {
    return '';
  }
}

/** Rueckkehr vom Anbieter: state pruefen, Code gegen Tokens tauschen. */
export async function finish(p: OAuthProvider, code: string, state: string, sessionId: string) {
  const s = pending.get(state);
  pending.delete(state);
  if (!s || s.provider !== p || s.sessionId !== sessionId || Date.now() - s.at > 10 * 60_000)
    throw new SyncError('Anmeldung abgelaufen – bitte erneut versuchen');
  const t = await tokenRequest(p, { grant_type: 'authorization_code', code, redirect_uri: s.redirect, code_verifier: s.verifier });
  return {
    memberId: s.memberId,
    email: emailFromIdToken(t.id_token),
    secret: { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 },
  };
}

/** Access-Token erneuern (Microsoft liefert dabei oft auch einen neuen Refresh-Token). */
export async function refreshToken(acc: SyncAccountPrivate): Promise<void> {
  if (!isOAuthProvider(acc.provider)) return;
  if (!acc.secret.refreshToken) throw new SyncError('Zugang abgelaufen – bitte Konto neu verbinden', 401, true);
  const t = await tokenRequest(acc.provider, { grant_type: 'refresh_token', refresh_token: acc.secret.refreshToken });
  acc.secret = {
    ...acc.secret,
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? acc.secret.refreshToken,
    expiresAt: Date.now() + t.expires_in * 1000,
  };
}
