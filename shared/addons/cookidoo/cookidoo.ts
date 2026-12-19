// Einkaufsliste ⇄ Cookidoo (Thermomix): Abgleich in beide Richtungen – reine Logik, ohne Netz (server/addons/cookidoo/*).
// Drei Stände je Eintrag: Kompass (Todo), Cookidoo (RemoteItem) und der zuletzt abgeglichene Stand (Base). Geändert hat
// sich die Seite, die vom letzten Stand abweicht; haben beide geändert, gilt Kompass (das letzte Tippen war meist hier).
import type { Todo } from '../../types.ts';

/** Eigener Eintrag (`a`, frei benennbar) oder Zutat aus einem Rezept (`i`, Name kommt von Cookidoo) */
export type CookidooKind = 'a' | 'i';
/** Eintrag in Cookidoo; `key` = Art + ':' + Cookidoo-ID (steht so auch in Todo.cookidoo) */
export interface RemoteItem {
  key: string;
  kind: CookidooKind;
  id: string;
  title: string;
  owned: boolean;
}
/** Zuletzt abgeglichener Stand; `hidden`: in Kompass bewusst nicht gezeigt (Zutat dort gelöscht oder schon abgehakt) */
export interface CookidooBase {
  title: string;
  owned: boolean;
  hidden?: boolean;
}

export type CookidooOp =
  | { op: 'add'; todoId: string; title: string }
  | { op: 'rename'; key: string; id: string; title: string }
  | { op: 'own'; key: string; kind: CookidooKind; id: string; owned: boolean }
  | { op: 'remove'; key: string; id: string };

export const cookidooKey = (kind: CookidooKind, id: string) => `${kind}:${id}`;

const TITLE_MAX = 120;
const same = (a: string, b: string) => a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de');

/** Neu angelegte Einträge den gesendeten Titeln zuordnen: über den Namen (Cookidoo muss die Reihenfolge nicht halten),
 *  was keinen gleichen Namen hat, über die Stelle (z. B. wenn Cookidoo den Namen anders schreibt). Ergebnis: je Titel der Eintrag oder undefined. */
export function pairCreated<T extends { name: string }>(titles: string[], created: T[]): (T | undefined)[] {
  const free = new Set(created);
  const byName = titles.map((t) => {
    const c = created.find((x) => free.has(x) && x.name && same(x.name, t));
    if (c) free.delete(c);
    return c;
  });
  return byName.map((c, i) => {
    if (c) return c;
    const at = created[i];
    if (at && free.has(at)) {
      free.delete(at);
      return at;
    }
    return undefined;
  });
}

/** Zutat lesbar: „Mehl (200 g)“; Menge aus Cookidoo (Wert oder Spanne, dazu die Einheit) */
export function ingredientTitle(name: string, quantity: unknown, unit?: string | null): string {
  const n = (k: string) => {
    const v = (quantity as Record<string, unknown> | null | undefined)?.[k];
    return typeof v === 'number' && v > 0 ? v : null;
  };
  const q = n('value') ? String(n('value')) : n('from') && n('to') ? `${n('from')}–${n('to')}` : '';
  const amount = [q, unit ?? ''].filter(Boolean).join(' ');
  return (amount ? `${name} (${amount})` : name).slice(0, TITLE_MAX);
}

/**
 * Ein Abgleich: ändert `todos` (nur Einkaufsliste) und `base` direkt und liefert, was an Cookidoo geht.
 * `make` legt einen neuen Eintrag der Einkaufsliste an (ID, Zeitstempel vom Aufrufer).
 * Der Stand in `base` für Änderungen an Cookidoo setzt erst der Aufrufer, wenn Cookidoo sie angenommen hat
 * (schlägt es fehl, versucht der nächste Abgleich es erneut, statt die Änderung in Kompass zurückzudrehen).
 */
export function planSync(
  remote: RemoteItem[],
  todos: Todo[],
  base: Record<string, CookidooBase>,
  make: (title: string, done: boolean) => Todo,
): { ops: CookidooOp[]; changed: boolean; todos: Todo[] } {
  const ops: CookidooOp[] = [];
  let changed = false;
  const shop = todos.filter((t) => t.list === 'shopping');
  const linked = new Map(shop.filter((t) => t.cookidoo).map((t) => [t.cookidoo!, t]));
  const seen = new Set<string>();
  const gone = new Set<string>();
  const added: Todo[] = [];
  const setDone = (t: Todo, done: boolean) => {
    t.done = done;
    t.doneAt = done ? new Date().toISOString() : null;
    changed = true;
  };

  for (const r of remote) {
    seen.add(r.key);
    const b = base[r.key];
    const t = linked.get(r.key);
    if (!b) {
      // Neu in Cookidoo: gleichnamigen offenen Eintrag aus Kompass verknüpfen (erstes Verbinden), sonst anlegen –
      // schon Abgehaktes nicht (Cookidoo hebt Abgehaktes lange auf; Kompass zeigt es erst, wenn es wieder offen ist)
      const twin = shop.find((x) => !x.cookidoo && !x.done && same(x.title, r.title) && !added.includes(x));
      if (twin) {
        twin.cookidoo = r.key;
        linked.set(r.key, twin);
        changed = true;
        if (r.owned) setDone(twin, true);
      } else if (!r.owned) {
        const n = make(r.title, false);
        n.cookidoo = r.key;
        added.push(n);
        changed = true;
      }
      base[r.key] = { title: r.title, owned: r.owned, ...(!twin && r.owned ? { hidden: true } : {}) };
      continue;
    }
    if (!t) {
      if (b.hidden) {
        // in Cookidoo wieder offen ⇒ in Kompass zeigen
        if (b.owned && !r.owned) {
          const n = make(r.title, false);
          n.cookidoo = r.key;
          added.push(n);
          changed = true;
          base[r.key] = { title: r.title, owned: false };
        } else base[r.key] = { ...b, title: r.title, owned: r.owned };
      } else if (r.kind === 'a')
        ops.push({ op: 'remove', key: r.key, id: r.id }); // in Kompass gelöscht
      else {
        // Zutaten lassen sich einzeln nicht löschen: als „habe ich“ abhaken und in Kompass ausblenden
        base[r.key] = { ...b, hidden: true };
        if (!r.owned) ops.push({ op: 'own', key: r.key, kind: 'i', id: r.id, owned: true });
      }
      continue;
    }
    // Abgehakt?
    if (t.done !== b.owned) {
      if (t.done !== r.owned) ops.push({ op: 'own', key: r.key, kind: r.kind, id: r.id, owned: t.done });
      else b.owned = r.owned;
    } else if (r.owned !== b.owned) {
      setDone(t, r.owned);
      b.owned = r.owned;
    }
    // Name: eigene Einträge in beide Richtungen, Zutaten nur von Cookidoo (z. B. andere Menge)
    if (r.kind === 'a' && t.title !== b.title) {
      if (!same(t.title, r.title)) ops.push({ op: 'rename', key: r.key, id: r.id, title: t.title });
      else b.title = r.title;
    } else if (r.title !== b.title) {
      if (t.title === b.title) {
        t.title = r.title;
        changed = true;
      }
      b.title = r.title;
    }
  }

  // In Cookidoo verschwunden (gelöscht, Rezept entfernt): auch in Kompass weg
  for (const key of Object.keys(base)) {
    if (seen.has(key)) continue;
    delete base[key];
    if (linked.has(key)) gone.add(linked.get(key)!.id);
  }
  // Neu in Kompass (offen, noch nicht verknüpft) ⇒ zu Cookidoo; Verknüpfung ohne Stand (z. B. nach Trennen) fällt weg
  for (const t of shop) {
    if (gone.has(t.id)) continue;
    if (t.cookidoo && !base[t.cookidoo]) {
      delete t.cookidoo;
      changed = true;
    }
    if (!t.cookidoo && !t.done) ops.push({ op: 'add', todoId: t.id, title: t.title });
  }
  if (gone.size) changed = true;
  return { ops, changed, todos: [...todos.filter((t) => !gone.has(t.id)), ...added] };
}
