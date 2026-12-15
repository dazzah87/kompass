// Rein: Vorschläge aus bisherigen Terminen („Fußball“, „Elternabend“) – beim Tippen des Titels in „Neuer Termin“.
// Nichts wird gespeichert oder gepflegt: die Liste entsteht jedes Mal aus den vorhandenen Terminen.

/** Was ein Vorschlag ins Formular übernimmt (Datum und Beginn bleiben, wie sie sind) */
export interface EventTemplate {
  title: string;
  memberIds: string[];
  allDay: boolean;
  /** Dauer in Minuten (ganztägig: ganze Tage × 1440) */
  minutes: number;
  location: string;
  /** Wie oft der Titel vorkommt (häufige zuerst) */
  count: number;
}

type Source = {
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  memberIds: string[];
  location?: string;
  origin?: string;
  vacation?: boolean;
};

/** Höchstens so viele Titel gehen an die App */
export const MAX_TEMPLATES = 200;
/** Ab so vielen Zeichen wird vorgeschlagen */
export const MIN_QUERY = 2;

const norm = (s: string) => s.trim().toLocaleLowerCase('de');
/** Wörter ohne Emoji und Satzzeichen: „⚽ Fußball-Training“ ⇒ fußball, training */
const words = (s: string) =>
  norm(s)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Vorlagen aus Terminen: je Titel der jüngste vergangene (sonst der nächste) Termin als Muster */
export function buildTemplates(events: readonly Source[], now: Date, max = MAX_TEMPLATES): EventTemplate[] {
  const by = new Map<string, { e: Source; count: number }>();
  const score = (e: Source) => {
    const t = Date.parse(e.start);
    return t <= +now ? t : -t;
  }; // vergangen vor künftig
  for (const e of events) {
    if (e.origin === 'holiday' || e.origin === 'birthday' || e.vacation || words(e.title).length === 0) continue;
    const k = norm(e.title);
    const old = by.get(k);
    if (!old) by.set(k, { e, count: 1 });
    else by.set(k, { e: score(e) > score(old.e) ? e : old.e, count: old.count + 1 });
  }
  return [...by.values()]
    .sort((a, b) => b.count - a.count || score(b.e) - score(a.e))
    .slice(0, max)
    .map(({ e, count }) => ({
      title: e.title.trim(),
      memberIds: e.memberIds,
      allDay: e.allDay,
      minutes: Math.max(e.allDay ? 1440 : 5, Math.round((Date.parse(e.end) - Date.parse(e.start)) / 60_000) || 0),
      location: e.location ?? '',
      count,
    }));
}

/** Passende Vorschläge zum getippten Titel: ein Wort beginnt mit dem Getippten. Genau getippte Titel fallen weg. */
export function matchTemplates(list: readonly EventTemplate[], query: string, limit = 3): EventTemplate[] {
  const q = words(query);
  if (norm(query).length < MIN_QUERY || q.length === 0) return [];
  const hit = (t: EventTemplate) => {
    const w = words(t.title);
    return q.every((x) => w.some((y) => y.startsWith(x)));
  };
  return list.filter((t) => norm(t.title) !== norm(query) && hit(t)).slice(0, limit);
}
