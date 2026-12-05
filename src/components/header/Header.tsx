import { Search, Settings as Gear } from 'lucide-react';
import { ParentChip } from './ParentChip';
import { useApp } from '../../ctx';
import { useNow, useProblems } from '../../hooks';
import { fmt } from '../../lib/date';
import { CalendarControls } from './CalendarControls';
import { FamilyBar } from './FamilyBar';
import { WeatherChip } from './WeatherChip';

const TITLES = { calendar: '', school: 'Stundenplan', chores: 'Aufgaben', lists: 'Listen', meals: 'Essensplan', vacation: 'Urlaub', contacts: 'Wichtige Nummern', settings: 'Einstellungen' } as const;

/** Kopfzeile: Uhr | Familienname, Ansicht-Steuerung, Suche, Wetter, Personen-Filter, Einstellungen */
export function Header({ online }: { online: boolean }) {
  const { settings, view, go, compact, openSearch, canManage, isAdmin, me } = useApp();
  const problems = useProblems(canManage, isAdmin);
  const secs = settings.display.showSeconds;
  const now = useNow(secs ? 1000 : 10_000);
  return (
    <header className="hdr">
      <div className="hdr-left">
        <div className="hdr-title">
          <span className="clock">{fmt(now, 'HH:mm')}{secs && <span className="sec">:{fmt(now, 'ss')}</span>}</span>
          <span className="bar">|</span>
          <span>{TITLES[view] || settings.familyName}</span>
          {!online && <span className="live-dot" title="Keine Live-Verbindung" />}
        </div>
        {view === 'calendar' || view === 'school'
          ? <CalendarControls />
          : <div className="hdr-ctrl muted" style={{ fontWeight: 600, height: 40 }}>{fmt(now, compact ? 'EEE, d. MMM' : 'EEEE, d. MMMM yyyy')}</div>}
      </div>
      <div className="hdr-right">
        <button className="gear press always" onClick={openSearch} aria-label="Suche" title="Suche"><Search size={24} /></button>
        <WeatherChip />
        {me.role === 'display' && <ParentChip />}
        {view !== 'settings' && <FamilyBar />}
        <button className={`gear press${problems.length ? ' has-dot' : ''}`} onClick={() => go('settings')} aria-label={problems.length ? 'Einstellungen – etwas klappt nicht' : 'Einstellungen'}><Gear size={26} /></button>
      </div>
    </header>
  );
}
