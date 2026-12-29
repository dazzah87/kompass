// Typen fuer Aufgaben, Listen (To-Do, Einkauf) – ueber shared/types.ts importieren.

export type TodoList = 'chores' | 'todo' | 'shopping';
/** school = an Schultagen: Mo–Fr ohne Feiertage und Schulferien (der eingestellten Länder) */
export type Repeat = 'none' | 'daily' | 'school' | 'weekly' | 'monthly';

export interface Todo {
  id: string;
  title: string;
  list: TodoList;
  memberId: string | null;
  /** Weitere Personen (nur To-Do-Liste): ein Eintrag für mehrere; fehlt/leer = nur memberId. Ohne memberId nie gesetzt */
  alsoIds?: string[];
  done: boolean;
  doneAt: string | null;
  repeat: Repeat;
  /** Erinnerung per Push (nur solange offen); null = keine */
  remind: TodoRemind | null;
  /** Routine (z. B. Morgen-/Abendroutine, id aus settings.todos.routines); fehlt/null = keine */
  routine?: string | null;
  /** Ohne Stern weiterführen (schon Gewohnheit): bleibt in „Mein Tag“, gibt aber keinen Stern und zählt nicht zum Wochenziel.
   *  Freiwillig, je Aufgabe; fehlt/false = mit Stern */
  noStar?: boolean;
  /** Tag (YYYY-MM-DD), ab dem neu geübt wird: Eltern tippten „Weiter üben“ oder schalteten den Stern wieder ein.
   *  Erst acht Wochen danach schlägt Kompass wieder „ohne Stern“ vor (shared/settled.ts). Fehlt = seit dem Anlegen */
  starSince?: string;
  /** Einkaufsliste mit Cookidoo verbunden: Art + Cookidoo-ID („a:…“ eigener Eintrag, „i:…“ Zutat), shared/addons/cookidoo/cookidoo.ts */
  cookidoo?: string;
  createdAt: string;
  createdBy: string | null;
}

/** Uhrzeit HH:MM; dazu je nach Rhythmus: einmalig = Datum, wöchentlich = Wochentag (1 = Mo), monatlich = Tag im Monat */
export interface TodoRemind {
  time: string;
  date?: string;
  weekday?: number;
  monthDay?: number;
}

/** Sterne je Person: diese Woche (ab Montag), insgesamt (fuer die Stufen), hoechste schon gefeierte Stufe (-1 = keine) */
/** spendable = Sterne zum Einlösen (Belohnungen); total zählt weiter alle für die Stufen; lastWeek = erledigte Aufgaben
 *  der Vorwoche (Mo–So, für das Wochenziel und das Taschengeld) */
export interface StarCount {
  week: number;
  lastWeek: number;
  total: number;
  seen: number;
  spendable: number;
}
