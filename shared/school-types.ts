// Typen fuer den Stundenplan (manuell gepflegt). Ueber shared/types.ts erreichbar.

/** Eine Schulstunde: Beginn/Ende als HH:MM */
export interface Period { start: string; end: string }
export interface TimetableCell { subject: string; room?: string }
export interface Timetable {
  memberId: string;
  /** Gilt ab diesem Tag (YYYY-MM-DD), z. B. neues Schuljahr oder Einschulung; null = ohne Startdatum */
  validFrom: string | null;
  periods: Period[];
  /** Schluessel "<Wochentag 1-5>-<Stunde ab 0>", z. B. "1-0" = Montag, 1. Stunde */
  cells: Record<string, TimetableCell>;
}
