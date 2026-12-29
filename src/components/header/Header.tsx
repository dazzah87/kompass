import { useEffect } from 'react';
import { Search, Settings as Gear } from 'lucide-react';
import { APP_NAME } from '../../../shared/app';
import { ParentChip } from './ParentChip';
import { useApp, type View } from '../../ctx';
import { useBoard, useNow, useProblems } from '../../hooks';
import { fmt } from '../../lib/date';
import { CalendarControls } from './CalendarControls';
import { CompactControls } from './CompactControls';
import { PeopleFold } from './PeopleFold';
import { PeopleButton } from './PeopleButton';
import { WeatherChip } from '../lazy';
import { AREA_NAME } from '../../lib/areas';

const TITLES = {
  calendar: '',
  school: AREA_NAME.school,
  chores: AREA_NAME.chores,
  lists: AREA_NAME.lists,
  vacation: AREA_NAME.vacation,
  contacts: AREA_NAME.contacts,
  home: AREA_NAME.home,
  settings: 'Einstellungen',
} as const;

/** Nur hier wirkt die Personen-Auswahl; in Vorfreude, Lokales und Musik bliebe Antippen ohne Folge */
const FILTERED = new Set<View>(['start', 'calendar', 'school', 'chores', 'lists']);

/** Uhr oben links: eigene Komponente, damit der Sekundentakt nur sie neu zeichnet */
function Clock({ secs }: { secs: boolean }) {
  const now = useNow(secs ? 1000 : 60_000); // ohne Sekunden: einmal pro Minute (auf die volle Minute) – spart Akku
  return (
    <span className="clock">
      {fmt(now, 'HH:mm')}
      {secs && <span className="sec">:{fmt(now, 'ss')}</span>}
    </span>
  );
}

/** Kopfzeile: oben Uhr + Familienname … Personen-Filter | Wetter, Suche, Einstellungen; darunter die Ansicht-Steuerung */
export function Header({ online }: { online: boolean }) {
  const { settings, view, toggleSettings, compact, openSearch, canManage, me } = useApp();
  const problems = useProblems(canManage);
  const now = useNow(60_000); // Datum; die Uhr zählt für sich (Clock) – sonst zeichnet jede Sekunde die ganze Kopfzeile neu
  // Titel des Browser-Tabs (Verlauf, VoiceOver): die offene Ansicht
  const page = view === 'start' ? 'Startseite' : TITLES[view] || AREA_NAME.calendar;
  useEffect(() => {
    document.title = `${page} – ${APP_NAME}`;
  }, [page]);
  // iPhone im Kalender: die Uhrzeit steht schon in der Statusleiste – Titel nur für VoiceOver, Steuerung rückt hoch
  const phoneCal = compact && view === 'calendar';
  // … und alles steht in einer Zeile: Zeitraum (Menü mit Heute und Ansicht), Pfeile, Personen hinter einem Knopf, Suche
  const oneRow = phoneCal;
  // Ohne Kalender-Knöpfe: Datum klein neben dem Titel statt in einer eigenen Zeile – so beginnt der Inhalt in jedem Bereich auf
  // derselben Höhe (Einstellungen: kein Datum – es sagt dort nichts; Startseite am iPad: eigenes großes Datum)
  const dated = view !== 'calendar' && view !== 'school' && view !== 'settings';
  const inlineDate = dated && view !== 'start';
  // Startseite als „Tafel“ (iPad mit Kalender): Uhr, Datum und Wetter stehen dort in der Startkarte – hier groß das Datum
  const board = useBoard() && view === 'start';
  return (
    <header className={`hdr${oneRow ? ' one-row' : ''}${view === 'start' ? ' big-clock' : ''}`}>
      <div className="hdr-left">
        <div className={`hdr-title${phoneCal ? ' sr-only' : ''}`}>
          {/* iPhone: die Uhr steht schon in der Statusleiste – überall weglassen, wie im Kalender */}
          {!compact && !board && <Clock secs={settings.display.showSeconds} />}
          {!compact && view !== 'start' && <span className="bar">|</span>}
          {/* Überschrift der Ansicht (VoiceOver: Überschriften-Rotor); im Kalender steht sichtbar der Familienname.
              Startseite am iPad: neben der großen Uhr kein Titel (nur für VoiceOver); am iPhone das Datum als Titel (daneben war kein Platz dafür, seit 29.12.2026) */}
          {view === 'start' ? (
            <h1 className={compact ? undefined : board ? 'st-family' : 'sr-only'}>
              {board ? fmt(now, 'EEEE, d. MMMM') : compact ? fmt(now, 'EEE, d. MMM') : 'Startseite'}
            </h1>
          ) : (
            <h1>
              {TITLES[view] || settings.familyName}
              {!TITLES[view] && <span className="sr-only"> – Kalender</span>}
            </h1>
          )}
          {inlineDate && <span className="hdr-date hdr-day">{fmt(now, 'EEE, d. MMM')}</span>}
          {/* Startseite am iPad: Datum in der Zeile der großen Uhr statt darunter – eine Zeile mehr Platz für die Kacheln */}
          {view === 'start' && !compact && !board && <span className="hdr-date st-date">{fmt(now, 'EEEE, d. MMMM yyyy')}</span>}
          {!online && <span className="live-dot" role="img" aria-label="Keine Live-Verbindung" title="Keine Live-Verbindung" />}
        </div>
        {(view === 'calendar' || view === 'school') && compact ? (
          <CompactControls oneRow={oneRow} />
        ) : (
          (view === 'calendar' || view === 'school') && <CalendarControls />
        )}
      </div>
      <div className="hdr-right">
        {me.role === 'display' && <ParentChip />}
        {FILTERED.has(view) && !oneRow && (compact ? <PeopleButton /> : <PeopleFold />)}
        {(FILTERED.has(view) || me.role === 'display') && view !== 'settings' && <span className="hdr-sep" aria-hidden />}
        {/* Startseite als Tafel: das Wetter steht dort groß in der Startkarte */}
        {!board && <WeatherChip />}
        <button className="gear press always" onClick={openSearch} aria-label="Suche" title="Suche">
          <Search size={24} />
        </button>
        <button
          className={`gear press${problems.length ? ' has-dot' : ''}`}
          onClick={toggleSettings}
          aria-pressed={view === 'settings'}
          aria-label={problems.length ? 'Einstellungen – etwas klappt nicht' : 'Einstellungen'}
        >
          <Gear size={24} />
        </button>
      </div>
    </header>
  );
}
