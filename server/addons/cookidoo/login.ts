// Anmeldung bei Cookidoo – inoffiziell, so wie die Cookidoo-App: OAuth 2.0 mit PKCE über das Vorwerk-Login (CIAM).
// Nachgebaut nach cookidoo-api (github.com/miaucl/cookidoo-api, MIT, Grundlage der Home-Assistant-Integration).
// Das Passwort geht nur beim Verbinden einmal an Vorwerk und wird nie gespeichert; danach genügt der Refresh-Token.
import { createHash, randomBytes } from 'node:crypto';
import type { CookidooLink } from '../../schema.ts';

export const CIAM = 'https://ciam.prod.cookidoo.vorwerk-digital.com';
const CLIENT_ID = 'mobile-android'; // öffentliche Kennung der App, kein Geheimnis (RFC 6749, 2.2)
const REDIRECT = 'com.vorwerk.cookidoo://code-grant';
const SCOPE = 'openid profile email offline offline_access';
/** Das Login steht hinter Cloudflare: ohne Browser-Kennung kommt oft 403 */
export const BROWSER = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
};

type Secret = CookidooLink['secret'];

/** Fehler mit verständlichem Text; `reconnect`: Anmeldung abgelaufen ⇒ in den Einstellungen neu verbinden */
export class CookidooError extends Error {
  readonly status: number;
  readonly reconnect: boolean;
  constructor(message: string, status = 502, reconnect = false) {
    super(message);
    this.status = status;
    this.reconnect = reconnect;
  }
}

/** Nur Vorwerk-Adressen über https – die Weiterleitungen tragen die Cookies einer laufenden Anmeldung */
function vorwerk(u: string, base: string): string {
  const url = new URL(u, base);
  if (url.protocol !== 'https:' || url.port || !/(^|\.)vorwerk(-digital)?\.com$/.test(url.hostname))
    throw new CookidooError('Anmeldung leitet zu einer fremden Adresse um', 502);
  return url.href;
}

let oidc: { auth: string; token: string } | null = null;
async function discovery() {
  if (oidc) return oidc;
  const res = await fetch(`${CIAM}/.well-known/openid-configuration`, {
    headers: BROWSER,
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  const d = (await res.json().catch(() => ({}))) as { authorization_endpoint?: unknown; token_endpoint?: unknown };
  if (!res.ok || typeof d.authorization_endpoint !== 'string' || typeof d.token_endpoint !== 'string')
    throw new CookidooError('Cookidoo-Anmeldung gerade nicht erreichbar');
  oidc = { auth: vorwerk(d.authorization_endpoint, CIAM), token: vorwerk(d.token_endpoint, CIAM) };
  return oidc;
}

/** Cookies einer Anmeldung (nur Name = Wert; alle Adressen sind Vorwerk) */
class Jar {
  private readonly map = new Map<string, string>();
  async fetch(url: string, init: RequestInit = {}): Promise<Response> {
    const cookie = [...this.map].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(url, {
      ...init,
      redirect: 'manual',
      headers: { ...BROWSER, ...(init.headers as Record<string, string>), ...(cookie ? { Cookie: cookie } : {}) },
      signal: AbortSignal.timeout(15_000),
    });
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0] ?? '';
      const i = pair.indexOf('=');
      if (i > 0) this.map.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
    return res;
  }
}
const redirectOf = (r: Response) => (r.status >= 300 && r.status < 400 ? r.headers.get('location') : null);

/** requestId aus dem Anmeldeformular */
export function requestIdOf(html: string): string {
  const m =
    /<input[^>]*name=["']requestId["'][^>]*value=["']([^"']+)["']/.exec(html) ??
    /<input[^>]*value=["']([0-9a-f-]{36})["'][^>]*name=["']requestId["']/.exec(html);
  if (!m?.[1]) throw new CookidooError('Cookidoo-Anmeldeseite hat sich geändert – Abgleich gerade nicht möglich');
  return m[1];
}

async function token(params: Record<string, string>): Promise<Secret> {
  const { token: url } = await discovery();
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    headers: { ...BROWSER, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: CLIENT_ID }),
    signal: AbortSignal.timeout(15_000),
  });
  const t = (await res.json().catch(() => ({}))) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (res.status === 400 || res.status === 401) throw new CookidooError('Cookidoo-Anmeldung abgelaufen – bitte neu verbinden', 401, true);
  if (!res.ok || typeof t.access_token !== 'string') throw new CookidooError(`Cookidoo antwortet nicht wie erwartet (${res.status})`);
  const expiresIn = typeof t.expires_in === 'number' ? t.expires_in : 43_200;
  return {
    accessToken: t.access_token,
    refreshToken: typeof t.refresh_token === 'string' ? t.refresh_token : params.refresh_token,
    expiresAt: Date.now() + expiresIn * 1000,
  };
}

/** Mit E-Mail und Passwort anmelden ⇒ Tokens */
export async function login(email: string, password: string): Promise<Secret> {
  const o = await discovery();
  const verifier = randomBytes(48).toString('base64url');
  const state = randomBytes(12).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const jar = new Jar();
  // 1. Anmeldeformular (Weiterleitungen folgen, Cookies sammeln)
  let url = `${o.auth}?${new URLSearchParams({ response_type: 'code', client_id: CLIENT_ID, redirect_uri: REDIRECT, market: 'de', scope: SCOPE, state, code_challenge: challenge, code_challenge_method: 'S256', ui_locales: 'de-DE' })}`;
  let res = await jar.fetch(url);
  for (let i = 0; i < 10 && redirectOf(res); i++) {
    await res.body?.cancel();
    url = vorwerk(redirectOf(res)!, url);
    res = await jar.fetch(url);
  }
  if (res.status !== 200) {
    await res.body?.cancel();
    throw new CookidooError(`Cookidoo-Anmeldung gerade nicht erreichbar (${res.status})`);
  }
  const requestId = requestIdOf(await res.text());
  // 2. Zugangsdaten senden und den Weiterleitungen bis zur App-Adresse folgen – dort steht der Code
  url = `${CIAM}/login-srv/login`;
  let init: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ requestId, username: email, password }),
  };
  let code: string | null = null;
  for (let i = 0; i < 10; i++) {
    const r = await jar.fetch(url, init);
    await r.body?.cancel();
    const loc = redirectOf(r);
    if (!loc) break;
    if (loc.startsWith(REDIRECT)) {
      const q = new URL(loc).searchParams;
      if (q.get('state') !== state) throw new CookidooError('Anmeldung abgelehnt – bitte erneut versuchen', 400);
      code = q.get('code');
      break;
    }
    url = vorwerk(loc, url);
    init = {};
  }
  if (!code) throw new CookidooError('E-Mail oder Passwort stimmt nicht', 400); // nicht 401: das hieße „Kompass-Anmeldung abgelaufen“
  return token({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: verifier });
}

/** Zugang erneuern (Cookidoo tauscht dabei meist auch den Refresh-Token) */
export async function refresh(secret: Secret): Promise<Secret> {
  if (!secret.refreshToken) throw new CookidooError('Cookidoo-Anmeldung abgelaufen – bitte neu verbinden', 401, true);
  return token({ grant_type: 'refresh_token', refresh_token: secret.refreshToken });
}

/** Nur für Tests: zwischengespeicherte Adressen vergessen */
export const forgetDiscovery = () => {
  oidc = null;
};
