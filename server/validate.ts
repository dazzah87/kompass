// Zentrale Eingabeprüfung: jede Route beschreibt, welche Felder sie annimmt (Form + Typ).
// Falscher Typ ⇒ Fehler 400 mit dem Namen des Felds (nie still weglassen: sonst „klappt“ eine Änderung, die nichts speichert);
// unbekannte Felder werden verworfen. Die fachliche Prüfung (Länge, Rechte, „gibt es die Person?“) bleibt in der Route.
// Die Form ist zugleich der Vertrag zur App: src/api.ts bekommt daraus die Eingabe-Typen (Hono RPC).
import { validator } from 'hono/validator';

/** Ein Feld: liefert den Wert im richtigen Typ oder undefined (fehlt/falscher Typ) */
export type Field<T> = (v: unknown) => T | undefined;
type Shape = Record<string, Field<unknown>>;
export type Input<S extends Shape> = { [K in keyof S]?: S[K] extends Field<infer T> ? T : never };

/** Eingabe passt nicht zur Form der Route – app.onError antwortet mit 400 und dieser Meldung */
export class InvalidInput extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const f = {
  string: (): Field<string> => (v) => (typeof v === 'string' ? v : undefined),
  boolean: (): Field<boolean> => (v) => (typeof v === 'boolean' ? v : undefined),
  number: (): Field<number> => (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined),
  /** einer der erlaubten Werte */
  oneOf:
    <const T extends string>(allowed: readonly T[]): Field<T> =>
    (v) =>
      allowed.includes(v as T) ? (v as T) : undefined,
  /** Verweis (z. B. Person): Text oder null (= niemand/Familie) */
  ref: (): Field<string | null> => (v) => (v === null || typeof v === 'string' ? v : undefined),
  /** Text oder null (z. B. „gilt ab“-Datum) */
  nullableString: (): Field<string | null> => (v) => (v === null || typeof v === 'string' ? v : undefined),
  /** Liste von Texten (anderes wird verworfen) */
  strings: (): Field<string[]> => (v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined),
  /** Zuordnung Text → Ja/Nein (anderes wird verworfen) */
  flags: (): Field<Record<string, boolean>> => (v) =>
    isObject(v) ? (Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'boolean')) as Record<string, boolean>) : undefined,
  /** Verschachtelte Struktur, die eine eigene, ausführliche Prüfung hat (Termin, Einstellungen, Stundenplan …) –
   *  Typ T ist der Vertrag zur App, geprüft wird in der Route */
  nested:
    <T>(): Field<T> =>
    (v) =>
      v === undefined ? undefined : (v as T),
};

/** Nur die beschriebenen Felder kommen durch (Rest wird verworfen – auch __proto__ & Co.) */
export function pick<S extends Shape>(shape: S, raw: unknown): Input<S> {
  if (raw !== undefined && raw !== null && !isObject(raw)) throw new InvalidInput('Ungültige Anfrage');
  const src = isObject(raw) ? raw : {};
  const out: Record<string, unknown> = {};
  for (const [k, field] of Object.entries(shape)) {
    if (!Object.prototype.hasOwnProperty.call(src, k) || src[k] === undefined) continue;
    const v = field(src[k]);
    if (v === undefined) throw new InvalidInput(`Ungültige Angabe: „${k}“`);
    out[k] = v;
  }
  return out as Input<S>;
}

/** Middleware: JSON-Inhalt nach Form prüfen; in der Route mit c.req.valid('json') lesen */
export const json = <S extends Shape>(shape: S) => validator('json', (raw) => pick(shape, raw));

/** Ganzer Inhalt mit eigener, ausführlicher Prüfung in der Route (z. B. mergeSettings, parseEvent):
 *  hier nur „ist ein Objekt“, T ist der Vertrag zur App */
export const whole = <T>() => validator('json', (raw): T => (isObject(raw) ? raw : {}) as T);

/** Middleware: Suchparameter (?a=b) nach Form prüfen; in der Route mit c.req.valid('query') lesen */
export const query = <S extends Shape>(shape: S) => validator('query', (raw) => pick(shape, raw));
