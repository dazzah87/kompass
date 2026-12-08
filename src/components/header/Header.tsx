import { Search, Settings as Gear } from 'lucide-react';
import { ParentChip } from './ParentChip';
import { useApp } from '../../ctx';
import { useNow, useProblems } from '../../hooks';
import { fmt } from '../../lib/date';
import { CalendarControls } from './CalendarControls';
import { FamilyBar } from './FamilyBar';
import { WeatherChip } from './WeatherChip';

const TITLES = { calendar: '', school: 'Stundenplan', chores: 'Aufgaben', lists: 'Listen', meals: 'Essensplan', vacation: 'Urlaub', contacts: 'Wichtige Nummern', settings: 'Einstellungen' } as const;

/** Kopfzeile: oben Uhr + Familienname … Personen-Filter | Wetter, Suche, Einstellungen; darunter die Ansicht-Steuerung */
export function Header({ online }: { online: boolean }) {
  const { settings, view, toggleSettings, compact, openSearch, canManage, isAdmin, me } = useApp();
  const problems = useProblems(canManage, isAdmin);
  const secs = settings.display.showSeconds;
  const now = useNow(secs ? 1000 : 60_000); // ohne Sekunden: einmal pro Minute (auf die volle Minute) – spart Akku
  return (
    <header className="hdr">
      <div className="hdr-left">
        <div className="hdr-title">
          <span className="clock">{fmt(now, 'HH:mm')}{secs && <span className="sec">:{fmt(now, 'ss')}</span>}</span>
          <span className="bar">|</span>
          <span>{TITLES[view] || settings.familyName}</span>
          {!online && <span className="live-dot" role="img" aria-label="Keine Live-Verbindung" title="Keine Live-Verbindung" />}
        </div>
        {view === 'calendar' || view === 'school'
          ? <CalendarControls />
          : <div className="hdr-ctrl muted" style={{ fontWeight: 600, height: 40 }}>{fmt(now, compact ? 'EEE, d. MMM' : 'EEEE, d. MMMM yyyy')}</div>}
      </div>
      <div className="hdr-right">
        {me.role === 'display' && <ParentChip />}
        {view !== 'settings' && <FamilyBar />}
        {view !== 'settings' && <span className="hdr-sep" aria-hidden />}
        <WeatherChip />
        <button className="gear press always" onClick={openSearch} aria-label="Suche" title="Suche"><Search size={22} /></button>
        <button className={`gear press${problems.length ? ' has-dot' : ''}`} onClick={toggleSettings} aria-pressed={view === 'settings'} aria-label={problems.length ? 'Einstellungen – etwas klappt nicht' : 'Einstellungen'}><Gear size={22} /></button>
      </div>
    </header>
  );
}
