// Einstellungen → Zustand: wie groß die Datenbank ist und welche Teile darin wachsen (Ziel G4).
// Rein: der Server misst (server/storageSize.ts), hier nur Namen und Auswahl für die Anzeige.

/** Ein Teil der Datenbank (Schlüssel in db.json) mit Größe in Bytes und Anzahl Einträgen (Liste/Objekt) */
export interface StoragePart {
  key: string;
  bytes: number;
  count: number | null;
}

/** Größen für den Zustand (GET /admin/status) */
export interface StorageStatus {
  /** db.json auf der Platte */
  dbBytes: number;
  /** die größten Teile zuerst */
  parts: StoragePart[];
  /** tägliche und einmalige Sicherungen (data/backups) */
  backupsBytes: number;
  /** Kartenbilder (data/tiles) */
  tilesBytes: number;
}

export const PART_TITLES: Record<string, string> = {
  events: 'Termine',
  todos: 'Aufgaben',
  todoLog: 'Sterne-Protokoll',
  sessions: 'Anmeldungen',
  geoCache: 'Orte für die Karte',
  holidayCache: 'Feiertage und Ferien',
  eventPeople: '„Für wen?“ bei Online-Terminen',
  contacts: 'Wichtige Nummern',
  timetables: 'Stundenpläne',
  redemptions: 'Eingelöste Belohnungen',
  pushSubs: 'Geräte mit Erinnerungen',
  calendars: 'Kalender',
  accounts: 'Kalender-Konten',
  cookidoo: 'Cookidoo',
  settings: 'Einstellungen',
};

/** Über dieser Größe wird der Zustand messingfarben: Speichern schreibt die ganze Datei neu */
export const DB_WARN_BYTES = 20 * 1024 * 1024;

/** „820 KB“, „1,4 MB“ */
export function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} Bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** „Termine 410 KB (1.234) · Aufgaben 80 KB (95) · …“ – die größten benannten Teile */
export function partsText(parts: readonly StoragePart[], max = 3): string {
  return parts
    .filter((p) => PART_TITLES[p.key])
    .slice(0, max)
    .map((p) => `${PART_TITLES[p.key]} ${sizeText(p.bytes)}${p.count === null ? '' : ` (${p.count.toLocaleString('de-DE')})`}`)
    .join(' · ');
}
