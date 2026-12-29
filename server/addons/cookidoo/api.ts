// Cookidoo-Einkaufsliste lesen und ändern (inoffiziell, wie die Cookidoo-App; Vorlage: cookidoo-api, MIT).
// Pfade liefert Cookidoo selbst (.well-known/home des Einkaufs-Dienstes); fehlt dort etwas, gelten die bekannten.
import { cookidooKey, ingredientTitle, type CookidooKind, type RemoteItem } from '../../../shared/addons/cookidoo/cookidoo.ts';
import { getDb, save } from '../../store.ts';
import { BROWSER, CookidooError, refresh } from './login.ts';

export const BASE = 'https://cookidoo.de';
const LANG = 'de-DE';
const RELS = {
  home: ['pantry:home', 'shopping/{lang}'],
  add: ['pantry:add-additional-items-v2', 'shopping/{lang}/additional-items/add'],
  rename: ['pantry:edit-additional-items', 'shopping/{lang}/additional-items/edit'],
  ownA: ['pantry:edit-additional-items-ownership', 'shopping/{lang}/additional-items/ownership/edit'],
  remove: ['pantry:remove-additional-items', 'shopping/{lang}/additional-items/remove'],
  ownI: ['pantry:edit-ingredients-ownership', 'shopping/{lang}/owned-ingredients/ownership/edit'],
} as const;
type Rel = keyof typeof RELS;

let paths: { at: number; map: Record<Rel, string> } | null = null;
const fill = (p: string) =>
  p
    .replace(/^https?:\/\/[^/]+\//, '')
    .replace(/\{[?&].*$/, '')
    .replace(/\{[^}]+\}/g, LANG)
    .replace(/^\//, '');
async function pathOf(rel: Rel): Promise<string> {
  if (!paths || Date.now() - paths.at > 86_400_000) {
    const links = await fetch(`${BASE}/shopping/.well-known/home`, {
      headers: { ...BROWSER, Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    })
      .then((r) => (r.ok ? r.json() : {}))
      .then((d) => (d as { _links?: Record<string, { href?: unknown }> })._links ?? {})
      .catch(() => ({}) as Record<string, { href?: unknown }>);
    const map = {} as Record<Rel, string>;
    for (const [k, [name, known]] of Object.entries(RELS) as [Rel, readonly [string, string]][]) {
      const href = links[name]?.href;
      const p = typeof href === 'string' ? fill(href) : '';
      map[k] = p.startsWith('shopping/') ? p : fill(known);
    }
    paths = { at: Date.now(), map };
  }
  return paths.map[rel];
}

let refreshing: Promise<void> | null = null;
function renew(): Promise<void> {
  refreshing ??= (async () => {
    const link = getDb().cookidoo.link;
    if (!link) throw new CookidooError('Nicht verbunden', 409);
    link.secret = await refresh(link.secret);
    save(); // neuer Refresh-Token sofort auf die Platte
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function call(method: 'GET' | 'POST', rel: Rel, body?: unknown): Promise<unknown> {
  // Anmeldung vom Anfang festhalten: wechselt das Konto beim Warten (Pfade, neuer Token), geht nichts mit der neuen hinaus
  const { link } = getDb().cookidoo;
  const url = `${BASE}/${await pathOf(rel)}`;
  const send = () => {
    if (!link?.secret.accessToken) throw new CookidooError('Nicht verbunden', 409);
    if (getDb().cookidoo.link !== link) throw new Error('Cookidoo: Anmeldung gewechselt');
    return fetch(url, {
      method,
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${link.secret.accessToken}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  };
  if ((link?.secret.expiresAt ?? 0) < Date.now() + 5 * 60_000) await renew();
  let res = await send();
  if (res.status === 401) {
    await res.body?.cancel();
    await renew();
    res = await send();
  }
  if (res.status === 401 || res.status === 403) {
    await res.body?.cancel();
    throw new CookidooError('Cookidoo-Anmeldung abgelaufen – bitte neu verbinden', 401, true);
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw new CookidooError(
      res.status === 429 ? 'Cookidoo: gerade zu viele Anfragen' : `Cookidoo antwortet nicht wie erwartet (${res.status})`,
      res.status === 429 ? 429 : 502,
    );
  }
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  } // Antworten ohne JSON (Löschen) zählen als „ok“
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
interface RawItem {
  id?: unknown;
  name?: unknown;
  isOwned?: unknown;
}
interface RawIngredient {
  id?: unknown;
  ingredientNotation?: unknown;
  isOwned?: unknown;
  quantity?: unknown;
  unitNotation?: unknown;
}

/** Die ganze Einkaufsliste. Unbekannter Aufbau ⇒ Fehler (nie leer weitermachen: das löschte in Kompass alles Verknüpfte) */
export async function fetchList(): Promise<RemoteItem[]> {
  const d = await call('GET', 'home');
  if (!isObj(d) || !Array.isArray(d.additionalItems) || !Array.isArray(d.recipes))
    throw new CookidooError('Cookidoo-Einkaufsliste hat ein unbekanntes Format');
  const out: RemoteItem[] = [];
  // Eintrag ohne lesbare ID oder Namen ⇒ Fehler statt überspringen: übersprungen gälte er als in Cookidoo gelöscht
  const unknown = () => new CookidooError('Cookidoo-Einkaufsliste hat ein unbekanntes Format');
  const push = (kind: CookidooKind, id: unknown, title: string, owned: unknown) => {
    if (typeof id !== 'string' || !id) throw unknown();
    if (title.trim()) out.push({ key: cookidooKey(kind, id), kind, id, title: title.trim(), owned: owned === true });
  };
  for (const a of d.additionalItems as RawItem[]) {
    if (!isObj(a) || typeof a.name !== 'string') throw unknown();
    push('a', a.id, a.name.slice(0, 120), a.isOwned);
  }
  const recipes = [...d.recipes, ...(Array.isArray(d.customerRecipes) ? d.customerRecipes : [])] as unknown[];
  for (const r of recipes) {
    if (!isObj(r) || !Array.isArray(r.recipeIngredientGroups)) throw unknown();
    for (const g of r.recipeIngredientGroups as RawIngredient[]) {
      if (!isObj(g) || typeof g.ingredientNotation !== 'string') throw unknown();
      push(
        'i',
        g.id,
        ingredientTitle(g.ingredientNotation, g.quantity, typeof g.unitNotation === 'string' ? g.unitNotation : null),
        g.isOwned,
      );
    }
  }
  return out;
}

/** Eigene Einträge anlegen ⇒ die neuen Einträge in derselben Reihenfolge */
export async function addItems(names: string[]): Promise<{ id: string; name: string }[]> {
  const d = await call('POST', 'add', { itemsValue: names });
  // Ohne Liste blieben die Einträge still unverknüpft ⇒ als Fehler melden (Hinweis am Zahnrad)
  if (!isObj(d) || !Array.isArray(d.data)) throw new CookidooError('Cookidoo hat das Hinzufügen nicht bestätigt');
  return (d.data as RawItem[])
    .filter((x) => isObj(x) && typeof x.id === 'string')
    .map((x) => ({ id: x.id as string, name: typeof x.name === 'string' ? x.name : '' }));
}
export const renameItems = (items: { id: string; name: string }[]) => call('POST', 'rename', { additionalItems: items });
export const removeItems = (ids: string[]) => call('POST', 'remove', { additionalItemIDs: ids });
export function ownItems(kind: CookidooKind, items: { id: string; owned: boolean }[]) {
  const list = items.map((x) => ({ id: x.id, isOwned: x.owned, ownedTimestamp: Math.floor(Date.now() / 1000) }));
  return kind === 'a' ? call('POST', 'ownA', { additionalItems: list }) : call('POST', 'ownI', { ingredients: list });
}

/** Nur für Tests: Pfade neu holen */
export const forgetPaths = () => {
  paths = null;
};
