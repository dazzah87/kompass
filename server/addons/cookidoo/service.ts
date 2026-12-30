// Abgleich Einkaufsliste ⇄ Cookidoo: alle paar Minuten und kurz nach jeder Änderung an der Einkaufsliste in Kompass.
// Immer nur einer gleichzeitig. Die Entscheidung trifft shared/addons/cookidoo/cookidoo.ts (planSync), hier nur Netz und Speichern.
import { startJob } from '../../schedule.ts';
import { pairCreated, planSync, type CookidooOp } from '../../../shared/addons/cookidoo/cookidoo.ts';
import { listOn } from '../../../shared/features.ts';
import type { Todo } from '../../../shared/types.ts';
import { bus } from '../../bus.ts';
import { markUsed } from '../../featureUse.ts';
import { getDb, nowIso, save, uid } from '../../store.ts';
import { addItems, fetchList, ownItems, removeItems, renameItems } from './api.ts';
import { CookidooError } from './login.ts';
import { bugText, messageOf, userText } from '../../errorKind.ts';
import { cleanText } from '../../../shared/text.ts';

export const POLL_MS = 60_000; // eine kleine Abfrage je Minute: Einträge aus der Cookidoo-App erscheinen bald
export const SOON_MS = 5_000;

let running: Promise<void> | null = null;
let lastSync: string | null = null;
let lastError: string | null = null;
let reconnect = false;
/** Seit wann der Abgleich ohne Erfolg bleibt (für den Hinweis am Zahnrad, shared/problems.ts) */
let failingSince: string | null = null;
/** Einkaufsliste beim letzten Abgleich (Titel, abgehakt) – ändert sie sich in Kompass, gleich abgleichen */
let seenShape = '';
let selfSave = false;

export interface CookidooStatus {
  connected: boolean;
  email: string | null;
  lastSync: string | null;
  error: string | null;
  reconnect: boolean;
}
export const cookidooStatus = (): CookidooStatus => {
  const l = getDb().cookidoo.link;
  return {
    connected: !!l,
    email: l?.email ?? null,
    lastSync: l ? lastSync : null,
    error: l ? lastError : null,
    reconnect: !!l && reconnect,
  };
};
/** Für die Hinweise am Zahnrad: Status und seit wann es nicht klappt (null = klappt) */
export const cookidooHealth = () => ({ ...cookidooStatus(), failingSince: getDb().cookidoo.link ? failingSince : null });

const shape = () =>
  JSON.stringify(
    getDb()
      .todos.filter((t) => t.list === 'shopping')
      .map((t) => [t.id, t.title, t.done]),
  );
const active = () => {
  const db = getDb();
  return !!db.cookidoo.link && listOn(db.settings, 'shopping') && !reconnect;
};
const make = (title: string, done: boolean): Todo => ({
  id: uid(),
  title,
  list: 'shopping',
  memberId: null,
  done,
  doneAt: done ? nowIso() : null,
  repeat: 'none',
  remind: null,
  createdAt: nowIso(),
  createdBy: null,
});
const saveTodos = () => {
  selfSave = true;
  try {
    save('todos');
  } finally {
    selfSave = false;
  }
};

type Link = ReturnType<typeof getDb>['cookidoo']['link'];
/** Nach jedem Warten auf Cookidoo: inzwischen getrennt oder neu verbunden (evtl. mit einem anderen Konto)? Dann gehört die
 *  Antwort zur alten Anmeldung und darf nichts mehr ändern – run() fängt für die neue von vorn an */
function sameLink(link: Link) {
  if (getDb().cookidoo.link !== link) throw new Error('Cookidoo: Anmeldung gewechselt');
}

/** Gesammelt an Cookidoo senden; den abgeglichenen Stand erst nach Erfolg setzen */
async function apply(ops: CookidooOp[], link: Link) {
  const items = () => getDb().cookidoo.items;
  const of = <K extends CookidooOp['op']>(k: K) => ops.filter((o): o is Extract<CookidooOp, { op: K }> => o.op === k);
  const remove = of('remove');
  if (remove.length) {
    await removeItems(remove.map((o) => o.id));
    sameLink(link);
    for (const o of remove) delete items()[o.key];
  }
  for (const kind of ['a', 'i'] as const) {
    const own = of('own').filter((o) => o.kind === kind);
    if (!own.length) continue;
    await ownItems(kind, own);
    sameLink(link);
    for (const o of own) {
      const b = items()[o.key];
      if (b) b.owned = o.owned;
    }
  }
  const rename = of('rename');
  if (rename.length) {
    await renameItems(rename.map((o) => ({ id: o.id, name: o.title })));
    sameLink(link);
    for (const o of rename) {
      const b = items()[o.key];
      if (b) b.title = o.title;
    }
  }
  const add = of('add');
  if (!add.length) return;
  const created = pairCreated(
    add.map((o) => o.title),
    await addItems(add.map((o) => o.title)),
  );
  sameLink(link);
  let linked = false;
  add.forEach((o, i) => {
    const c = created[i];
    if (!c) return;
    const key = `a:${c.id}`;
    items()[key] = { title: c.name || o.title, owned: false };
    // Eintrag inzwischen gelöscht? Dann entfernt der nächste Abgleich ihn auch in Cookidoo
    const t = getDb().todos.find((x) => x.id === o.todoId);
    if (t && !t.cookidoo) {
      t.cookidoo = key;
      linked = true;
    }
  });
  if (linked) saveTodos();
}

/** Zuletzt protokollierte Störung: nur beim Wechsel, sonst jede Minute dieselbe Zeile */
let logged = '';
function logFailure(text: string, e: unknown) {
  const bug = text === bugText('Cookidoo'); // ein anderer Programmfehler ist eine eigene Zeile wert
  const id = bug ? messageOf(e) : text;
  if (id === logged) return;
  logged = id;
  // bei Netzfehlern auch der ursprüngliche Grund (z. B. ECONNRESET), der steht nicht im Text für den Nutzer
  const code = (e as { cause?: { code?: string } } | null)?.cause?.code;
  const reason = [messageOf(e), code].filter((x) => x && x !== text).join(' ');
  console.warn(cleanText(`[cookidoo] ${text}${reason ? ` (${reason})` : ''}`, 400));
}

async function run() {
  if (!active()) return;
  const before = JSON.stringify(getDb().cookidoo.items);
  const { link } = getDb().cookidoo;
  try {
    const remote = await fetchList();
    sameLink(link);
    const db = getDb();
    const { ops, changed, todos } = planSync(remote, db.todos, db.cookidoo.items, make);
    // Änderungen aus Cookidoo zählen als Benutzung: wer nur in der Cookidoo-App einkauft, behält den Abgleich
    if (changed) {
      db.todos = todos;
      markUsed('shopping');
      saveTodos();
    }
    await apply(ops, link);
    lastSync = nowIso();
    if (logged) console.log('[cookidoo] Abgleich klappt wieder');
    logged = '';
    lastError = null;
    failingSince = null;
  } catch (e) {
    if (getDb().cookidoo.link !== link) return await run(); // auch der Fehler gehört zur alten Anmeldung (getrennt: tut nichts)
    lastError = userText(e, CookidooError, 'Cookidoo', () => {});
    logFailure(lastError, e);
    reconnect = e instanceof CookidooError && e.reconnect;
    failingSince ??= nowIso();
  } finally {
    seenShape = shape();
    // db.json nur neu schreiben, wenn sich der abgeglichene Stand geändert hat (Einkaufsliste und Tokens speichern selbst)
    if (JSON.stringify(getDb().cookidoo.items) !== before) save();
  }
}

/** Jetzt abgleichen (läuft schon einer, auf diesen warten) */
export function syncCookidoo(): Promise<void> {
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}

/** Nach dem Verbinden oder Trennen: Fehler vergessen, Abgleich wieder erlauben */
export function resetCookidoo() {
  lastError = null;
  logged = '';
  reconnect = false;
  lastSync = null;
  seenShape = '';
  failingSince = null;
}

let soon: ReturnType<typeof setTimeout> | null = null;
/** Abgleich alle POLL_MS und kurz nach Änderungen an der Einkaufsliste (nicht nach eigenen) */
export function startCookidoo(ms = POLL_MS) {
  bus.on('change', (topic) => {
    if (topic !== 'todos' || selfSave || soon || !active() || shape() === seenShape) return;
    soon = setTimeout(() => {
      soon = null;
      void syncCookidoo();
    }, SOON_MS);
  });
  return startJob({ name: 'cookidoo', every: ms, first: 5_000, run: syncCookidoo });
}
