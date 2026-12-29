import { useRef, useState } from 'react';
import { Baby, CalendarDays, CircleCheckBig, KeyRound, Monitor, Shield, SlidersHorizontal, Users } from 'lucide-react';
import { useApp } from '../../ctx';
import { SlideMark } from '../SlideMark';
import { Switch } from '../ui';
import { AccountSettings } from './AccountSettings';
import { CalendarSettings } from './CalendarSettings';
import { ChoresSettings } from './ChoresSettings';
import { RoutineSettings } from './RoutineSettings';
import { KidsSettings } from './KidsSettings';
import { DataSettings } from './DataSettings';
import { DisplaySettings } from './DisplaySettings';
import { FamilySettings } from './FamilySettings';
import { FeaturesSettings } from './FeaturesSettings';
import { UsersSettings } from './UsersSettings';
import { VersionInfo } from './VersionInfo';
import { ProblemBanner } from './ProblemBanner';
import { TokenSettings } from './TokenSettings';
import { StatusSettings } from './StatusSettings';

type Tab = 'display' | 'family' | 'account' | 'features' | 'calendar' | 'chores' | 'kids' | 'admin';
/** Reiter früherer Versionen (gemerkt je Gerät) → heutiger Reiter */
const OLD_TAB: Record<string, Tab> = { school: 'kids', contacts: 'features', general: 'features', users: 'admin', data: 'admin' };
const TAB_KEY = 'pk.settingsTab'; // zuletzt geoeffneter Reiter (je Geraet)
const ADV_KEY = 'pk.advanced'; // Schalter „Erweitert“ (je Geraet)

/**
 * Einstellungen: ein Reiter je Bereich, alphabetisch, jeweils ein Wort.
 *  - alle: Anzeige (oben alle Hinweise), Konto (nur, was mich selbst betrifft)
 *  - Eltern: Aufgaben, Familie (inkl. Familienname), Funktionen (an/aus, Wetter), Kalender, Kinder („Mein Tag“, Belohnungen, Wand-iPad/PIN, Stundenpläne)
 *  - Verwalter mit Schalter „Erweitert“ (anfangs aus, je Geraet gemerkt): Verwaltung (Zustand, Logins, API-Schluessel, Daten & Sicherung)
 *  Wichtige Nummern werden direkt unter „Lokales“ gepflegt (kein eigener Reiter).
 * Geoeffnet wird der zuletzt benutzte Reiter, sonst der erste sichtbare.
 */
export function SettingsView() {
  const { canManage, isAdmin, settings } = useApp();
  // null = erster sichtbarer Reiter (alphabetisch: „Anzeige“)
  // Direktlink (#/settings?tab=features) geht vor dem zuletzt benutzten Reiter
  const [chosen, setChosen] = useState<Tab | null>(() => {
    const linked = new URLSearchParams(location.hash.split('?')[1] ?? '').get('tab');
    if (linked) return linked as Tab;
    try {
      const t = localStorage.getItem(TAB_KEY);
      return t ? (OLD_TAB[t] ?? (t as Tab)) : null;
    } catch {
      return null;
    }
  });
  const pane = useRef<HTMLDivElement>(null);
  const setTab = (t: Tab) => {
    setChosen(t);
    if (pane.current) pane.current.scrollTop = 0; // jeder Reiter beginnt oben
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {
      /* privater Modus: dann eben nicht merken */
    }
  };
  const [presetMember, setPresetMember] = useState<string | null>(null);
  const [advanced, setAdvanced] = useState(() => {
    try {
      return localStorage.getItem(ADV_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleAdvanced = (v: boolean) => {
    setAdvanced(v);
    try {
      localStorage.setItem(ADV_KEY, v ? '1' : '0');
    } catch {
      /* privater Modus: nur fuer diese Sitzung */
    }
  };
  // was nur der Verwalter kann, liegt hinter „Erweitert“
  const adminArea = isAdmin && advanced;
  const tabs: { id: Tab; label: string; icon: typeof Monitor; show: boolean }[] = [
    { id: 'display', label: 'Anzeige', icon: Monitor, show: true },
    { id: 'family', label: 'Familie', icon: Users, show: canManage },
    { id: 'account', label: 'Konto', icon: KeyRound, show: true },
    // je Bereich ein Reiter (nur Eltern); „Verwaltung“ nur fuer den Verwalter mit „Erweitert“
    { id: 'features', label: 'Funktionen', icon: SlidersHorizontal, show: canManage },
    { id: 'calendar', label: 'Kalender', icon: CalendarDays, show: canManage },
    { id: 'chores', label: 'Aufgaben', icon: CircleCheckBig, show: canManage && settings.features.chores },
    { id: 'kids', label: 'Kinder', icon: Baby, show: canManage },
    { id: 'admin', label: 'Verwaltung', icon: Shield, show: adminArea },
  ];
  const visible = tabs.filter((t) => t.show).sort((a, b) => a.label.localeCompare(b.label, 'de'));
  // ausgeblendeter Reiter (z. B. „Erweitert“ ausgeschaltet) ⇒ wieder der erste
  const tab: Tab = visible.find((t) => t.id === chosen)?.id ?? visible[0]?.id ?? 'display';
  const createLogin = (memberId: string) => {
    toggleAdvanced(true);
    setPresetMember(memberId);
    setTab('admin');
  };

  return (
    <div className="settings">
      <SlideMark as="nav" className="tabs">
        {visible.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`tab press${tab === id ? ' on' : ''}`}
            onClick={() => setTab(id)}
            aria-current={tab === id ? 'page' : undefined}
          >
            <Icon size={20} /> {label}
          </button>
        ))}
        {isAdmin && (
          <label className="adv-toggle">
            <Switch on={advanced} onChange={toggleAdvanced} label="Erweiterte Einstellungen" /> Erweitert
          </label>
        )}
      </SlideMark>
      <div className="pane" ref={pane}>
        <ProblemBanner
          tab={tab}
          full={tab === 'display'}
          onAll={() => setTab('display')}
          onLook={(t) => {
            if (t === 'admin') toggleAdvanced(true);
            setTab(t);
          }}
        />
        {/* key: der neue Reiter blendet ein (settings/main.css) */}
        <div key={tab} className="pane-in">
          {tab === 'display' && <DisplaySettings />}
          {tab === 'family' && <FamilySettings onCreateLogin={createLogin} />}
          {tab === 'account' && <AccountSettings />}
          {tab === 'features' && <FeaturesSettings />}
          {tab === 'calendar' && <CalendarSettings />}
          {tab === 'chores' && (
            <>
              <ChoresSettings />
              <RoutineSettings />
            </>
          )}
          {tab === 'kids' && <KidsSettings />}
          {tab === 'admin' && (
            <>
              <StatusSettings />
              <UsersSettings presetMember={presetMember} />
              <TokenSettings />
              <DataSettings />
            </>
          )}
        </div>
        <VersionInfo />
      </div>
    </div>
  );
}
