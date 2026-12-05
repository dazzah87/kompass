import { useState } from 'react';
import { Backpack, Phone, CalendarDays, CircleCheckBig, Database, KeyRound, Monitor, Shield, SlidersHorizontal, Users } from 'lucide-react';
import { useApp } from '../../ctx';
import { Switch } from '../ui';
import { AccountSettings } from './AccountSettings';
import { CalendarSettings } from './CalendarSettings';
import { ChoresSettings } from './ChoresSettings';
import { ContactsSettings } from './ContactsSettings';
import { SchoolSettings } from './SchoolSettings';
import { DataSettings } from './DataSettings';
import { DisplaySettings } from './DisplaySettings';
import { FamilySettings } from './FamilySettings';
import { GeneralSettings } from './GeneralSettings';
import { UsersSettings } from './UsersSettings';
import { VersionInfo } from './VersionInfo';
import { ProblemBanner } from './ProblemBanner';

type Tab = 'display' | 'family' | 'account' | 'general' | 'calendar' | 'chores' | 'contacts' | 'school' | 'users' | 'data';
const ADV_KEY = 'pk.advanced';
const TAB_KEY = 'pk.settingsTab'; // zuletzt geoeffneter Reiter (je Geraet)

/**
 * Einstellungen: ein Reiter je Bereich, alphabetisch, jeweils ein Wort.
 *  - alle: Anzeige (nur dieses Geraet), Konto
 *  - Eltern: Allgemein, Aufgaben, Familie, Kalender, Stundenplan; Nummern (wenn eingeschaltet)
 *  - Admin mit „Erweitert“: Daten, Logins
 * Geoeffnet wird der zuletzt benutzte Reiter, sonst der erste sichtbare.
 */
export function SettingsView() {
  const { canManage, isAdmin, settings } = useApp();
  // „Erweitert“ standardmaessig aus; einmal eingeschaltet bleibt es auf diesem Geraet an
  const [advanced, setAdvanced] = useState(() => { try { return localStorage.getItem(ADV_KEY) === '1'; } catch { return false; } });
  // null = erster sichtbarer Reiter (alphabetisch: „Allgemein“ fuer Eltern, sonst „Anzeige“)
  const [chosen, setChosen] = useState<Tab | null>(() => { try { return localStorage.getItem(TAB_KEY) as Tab | null; } catch { return null; } });
  const setTab = (t: Tab) => {
    setChosen(t);
    try { localStorage.setItem(TAB_KEY, t); } catch { /* privater Modus: dann eben nicht merken */ }
  };
  const [presetMember, setPresetMember] = useState<string | null>(null);
  const toggleAdvanced = (v: boolean) => {
    setAdvanced(v);
    try { localStorage.setItem(ADV_KEY, v ? '1' : '0'); } catch { /* egal */ }
  };
  const tabs: { id: Tab; label: string; icon: typeof Monitor; show: boolean }[] = [
    { id: 'display', label: 'Anzeige', icon: Monitor, show: true },
    { id: 'family', label: 'Familie', icon: Users, show: canManage },
    { id: 'account', label: 'Konto', icon: KeyRound, show: true },
    // je Bereich ein Reiter (nur Eltern); „Erweitert“ blendet nur noch Logins und Daten ein
    { id: 'general', label: 'Allgemein', icon: SlidersHorizontal, show: canManage },
    { id: 'calendar', label: 'Kalender', icon: CalendarDays, show: canManage },
    { id: 'chores', label: 'Aufgaben', icon: CircleCheckBig, show: canManage },
    { id: 'school', label: 'Stundenplan', icon: Backpack, show: canManage },
    { id: 'contacts', label: 'Nummern', icon: Phone, show: canManage && settings.features.contacts },
    { id: 'users', label: 'Logins', icon: Shield, show: advanced && isAdmin },
    { id: 'data', label: 'Daten', icon: Database, show: advanced && isAdmin },
  ];
  const visible = tabs.filter((t) => t.show).sort((a, b) => a.label.localeCompare(b.label, 'de'));
  // ausgeblendeter Reiter (z. B. „Erweitert“ ausgeschaltet) ⇒ wieder der erste
  const tab: Tab = visible.find((t) => t.id === chosen)?.id ?? visible[0]?.id ?? 'display';
  const createLogin = (memberId: string) => { toggleAdvanced(true); setPresetMember(memberId); setTab('users'); };

  return (
    <div className="settings">
      <nav className="tabs">
        {visible.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`tab press${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}><Icon size={19} /> {label}</button>
        ))}
        {canManage && (
          <label className="adv-toggle hide-compact">
            <Switch on={advanced} onChange={toggleAdvanced} label="Erweiterte Einstellungen" /> Erweitert
          </label>
        )}
      </nav>
      <div className="pane">
        <ProblemBanner onLook={(t) => { if (t === 'data') toggleAdvanced(true); setTab(t); }} />
        {tab === 'display' && <DisplaySettings />}
        {tab === 'family' && <FamilySettings onCreateLogin={createLogin} />}
        {tab === 'account' && <AccountSettings advanced={advanced} />}
        {tab === 'general' && <GeneralSettings />}
        {tab === 'calendar' && <CalendarSettings />}
        {tab === 'chores' && <ChoresSettings />}
        {tab === 'school' && <SchoolSettings />}
        {tab === 'contacts' && <ContactsSettings />}
        {tab === 'users' && <UsersSettings presetMember={presetMember} />}
        {tab === 'data' && <DataSettings />}
        <VersionInfo />
      </div>
    </div>
  );
}
