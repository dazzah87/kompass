import { useState } from 'react';
import { Baby, CalendarDays, CircleCheckBig, KeyRound, Monitor, Shield, SlidersHorizontal, Users } from 'lucide-react';
import { useApp } from '../../ctx';
import { Switch } from '../ui';
import { AccountSettings } from './AccountSettings';
import { CalendarSettings } from './CalendarSettings';
import { ChoresSettings } from './ChoresSettings';
import { RoutineSettings } from './RoutineSettings';
import { KidsSettings } from './KidsSettings';
import { DataSettings } from './DataSettings';
import { DisplaySettings } from './DisplaySettings';
import { FamilySettings } from './FamilySettings';
import { GeneralSettings } from './GeneralSettings';
import { UsersSettings } from './UsersSettings';
import { VersionInfo } from './VersionInfo';
import { ProblemBanner } from './ProblemBanner';
import { TokenSettings } from './TokenSettings';
import { StatusSettings } from './StatusSettings';

type Tab = 'display' | 'family' | 'account' | 'general' | 'calendar' | 'chores' | 'kids' | 'admin';
/** Reiter früherer Versionen (gemerkt je Gerät) → heutiger Reiter */
const OLD_TAB: Record<string, Tab> = { school: 'kids', contacts: 'general', users: 'admin', data: 'admin' };
const TAB_KEY = 'pk.settingsTab'; // zuletzt geoeffneter Reiter (je Geraet)
const ADV_KEY = 'pk.advanced'; // Schalter „Erweitert“ (je Geraet)

/**
 * Einstellungen: ein Reiter je Bereich, alphabetisch, jeweils ein Wort.
 *  - alle: Anzeige; Konto (beim Verwalter nur mit „Erweitert“)
 *  - Eltern: Allgemein (inkl. Funktionen an/aus), Aufgaben, Familie, Kalender, Kinder („Mein Tag“, Belohnungen, Wand-iPad/PIN, Stundenpläne)
 *  - Verwalter mit Schalter „Erweitert“ (anfangs aus, je Geraet gemerkt): Konto und Verwaltung (Zustand, Logins, API-Schluessel, Daten & Sicherung)
 *  Wichtige Nummern werden direkt unter „Nummern“ gepflegt (kein eigener Reiter).
 * Geoeffnet wird der zuletzt benutzte Reiter, sonst der erste sichtbare.
 */
export function SettingsView() {
  const { canManage, isAdmin, settings } = useApp();
  // null = erster sichtbarer Reiter (alphabetisch: „Allgemein“ fuer Eltern, sonst „Anzeige“)
  const [chosen, setChosen] = useState<Tab | null>(() => { try { const t = localStorage.getItem(TAB_KEY); return t ? OLD_TAB[t] ?? (t as Tab) : null; } catch { return null; } });
  const setTab = (t: Tab) => {
    setChosen(t);
    try { localStorage.setItem(TAB_KEY, t); } catch { /* privater Modus: dann eben nicht merken */ }
  };
  const [presetMember, setPresetMember] = useState<string | null>(null);
  const [advanced, setAdvanced] = useState(() => { try { return localStorage.getItem(ADV_KEY) === '1'; } catch { return false; } });
  const toggleAdvanced = (v: boolean) => {
    setAdvanced(v);
    try { localStorage.setItem(ADV_KEY, v ? '1' : '0'); } catch { /* privater Modus: nur fuer diese Sitzung */ }
  };
  // was nur der Verwalter kann, liegt hinter „Erweitert“
  const adminArea = isAdmin && advanced;
  const tabs: { id: Tab; label: string; icon: typeof Monitor; show: boolean }[] = [
    { id: 'display', label: 'Anzeige', icon: Monitor, show: true },
    { id: 'family', label: 'Familie', icon: Users, show: canManage },
    { id: 'account', label: 'Konto', icon: KeyRound, show: !isAdmin || adminArea },
    // je Bereich ein Reiter (nur Eltern); „Verwaltung“ nur fuer den Verwalter mit „Erweitert“
    { id: 'general', label: 'Allgemein', icon: SlidersHorizontal, show: canManage },
    { id: 'calendar', label: 'Kalender', icon: CalendarDays, show: canManage },
    { id: 'chores', label: 'Aufgaben', icon: CircleCheckBig, show: canManage && settings.features.chores },
    { id: 'kids', label: 'Kinder', icon: Baby, show: canManage },
    { id: 'admin', label: 'Verwaltung', icon: Shield, show: adminArea },
  ];
  const visible = tabs.filter((t) => t.show).sort((a, b) => a.label.localeCompare(b.label, 'de'));
  // ausgeblendeter Reiter (z. B. „Erweitert“ ausgeschaltet) ⇒ wieder der erste
  const tab: Tab = visible.find((t) => t.id === chosen)?.id ?? visible[0]?.id ?? 'display';
  const createLogin = (memberId: string) => { toggleAdvanced(true); setPresetMember(memberId); setTab('admin'); };

  return (
    <div className="settings">
      <nav className="tabs">
        {visible.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`tab press${tab === id ? ' on' : ''}`} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}><Icon size={20} /> {label}</button>
        ))}
        {isAdmin && (
          <label className="adv-toggle">
            <Switch on={advanced} onChange={toggleAdvanced} label="Erweiterte Einstellungen" /> Erweitert
          </label>
        )}
      </nav>
      <div className="pane">
        <ProblemBanner tab={tab} full={tab === 'general' || !visible.some((t) => t.id === 'general')} onAll={() => setTab('general')}
          onLook={(t) => { if (t === 'admin' || (t === 'account' && isAdmin)) toggleAdvanced(true); setTab(t); }} />
        {tab === 'display' && <DisplaySettings />}
        {tab === 'family' && <FamilySettings onCreateLogin={createLogin} />}
        {tab === 'account' && <AccountSettings />}
        {tab === 'general' && <GeneralSettings />}
        {tab === 'calendar' && <CalendarSettings />}
        {tab === 'chores' && <><ChoresSettings /><RoutineSettings /></>}
        {tab === 'kids' && <KidsSettings />}
        {tab === 'admin' && <><StatusSettings /><UsersSettings presetMember={presetMember} /><TokenSettings /><DataSettings /></>}
        <VersionInfo />
      </div>
    </div>
  );
}
