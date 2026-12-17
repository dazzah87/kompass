import { Search, Settings as Gear } from 'lucide-react';
import { ParentChip } from './ParentChip';
import { useApp } from '../../ctx';
import { useNow, useProblems } from '../../hooks';
import { fmt } from '../../lib/date';
import { CalendarControls } from './CalendarControls';
import { CompactControls } from './CompactControls';
import { FamilyBar } from './FamilyBar';
import { WeatherChip } from '../lazy';

const TITLES = {
  calendar: '',
  school: 'Stundenplan',
  chores: 'Aufgaben',
  lists: 'Listen',
  vacation: 'Vorfreude',
  contacts: 'Lokales',
  home: 'Musik',
  settings: 'Einstellungen',
} as const;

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
  // iPhone im Kalender: die Uhrzeit steht schon in der Statusleiste – Titel nur für VoiceOver, Steuerung rückt hoch
  const phoneCal = compact && view === 'calendar';
  // … und alles steht in einer Zeile: Zeitraum (Menü mit Heute und Ansicht), Pfeile, Personen hinter einem Knopf, Suche
  const oneRow = phoneCal;
  return (
    <header className={`hdr${oneRow ? ' one-row' : ''}${view === 'start' ? ' big-clock' : ''}`}>
      <div className="hdr-left">
        <div className={`hdr-title${phoneCal ? ' sr-only' : ''}`}>
          <Clock secs={settings.display.showSeconds} />
          {view !== 'start' && <span className="bar">|</span>}
          {/* Überschrift der Ansicht (VoiceOver: Überschriften-Rotor); im Kalender steht sichtbar der Familienname */}
          {/* Startseite: neben der großen Uhr kein Titel (nur für VoiceOver) */}
          {view === 'start' ? (
            <h1 className="sr-only">Startseite</h1>
          ) : (
            <h1>
              {TITLES[view] || settings.familyName}
              {!TITLES[view] && <span className="sr-only"> – Kalender</span>}
            </h1>
          )}
          {!online && <span className="live-dot" role="img" aria-label="Keine Live-Verbindung" title="Keine Live-Verbindung" />}
        </div>
        {(view === 'calendar' || view === 'school') && compact ? (
          <CompactControls oneRow={oneRow} />
        ) : view === 'calendar' || view === 'school' ? (
          <CalendarControls />
        ) : (
          // Einstellungen: kein Datum – es sagt dort nichts
          view !== 'settings' && (
            <div className="hdr-ctrl muted u-fw-semibold hdr-date">{fmt(now, compact ? 'EEE, d. MMM' : 'EEEE, d. MMMM yyyy')}</div>
          )
        )}
      </div>
      <div className="hdr-right">
        {me.role === 'display' && <ParentChip />}
        {view !== 'settings' && !oneRow && <FamilyBar />}
        {view !== 'settings' && <span className="hdr-sep" aria-hidden />}
        {/* Startseite: Wetter als eigene Kachel */}
        {view !== 'start' && <WeatherChip />}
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
