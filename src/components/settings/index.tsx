import { useState } from 'react';
import { Database, KeyRound, Monitor, Shield, SlidersHorizontal, Users } from 'lucide-react';
import { useApp } from '../../ctx';
import { useMedia } from '../../hooks';
import { Switch } from '../ui';
import { AccountSettings } from './AccountSettings';
import { DataSettings } from './DataSettings';
import { DisplaySettings } from './DisplaySettings';
import { FamilySettings } from './FamilySettings';
import { GeneralSettings } from './GeneralSettings';
import { UsersSettings } from './UsersSettings';
import { VersionInfo } from './VersionInfo';
import { ProblemBanner } from './ProblemBanner';

type Tab = 'display' | 'family' | 'account' | 'general' | 'users' | 'data';
const ADV_KEY = 'pk.advanced';

/**
 * Einstellungen in zwei Stufen:
 *  - einfach (iPad/iPhone, Touch): Anzeige, Familie (mit Kalendern), Konto
 *  - erweitert (Rechner/Browser): zusaetzlich Allgemein, Logins, Daten
 *  Reiter stehen alphabetisch.
 */
export function SettingsView() {
  const { canManage, isAdmin } = useApp();
  const desktop = useMedia('(pointer: fine) and (min-width: 1000px)');
  const [advanced, setAdvanced] = useState(() => localStorage.getItem(ADV_KEY) === null ? desktop : localStorage.getItem(ADV_KEY) === '1');
  // null = erster sichtbarer Reiter (alphabetisch: „Allgemein“, wenn erweitert, sonst „Anzeige“)
  const [chosen, setTab] = useState<Tab | null>(null);
  const [presetMember, setPresetMember] = useState<string | null>(null);
  const toggleAdvanced = (v: boolean) => {
    setAdvanced(v);
    try { localStorage.setItem(ADV_KEY, v ? '1' : '0'); } catch { /* egal */ }
  };
  const tabs: { id: Tab; label: string; icon: typeof Monitor; show: boolean }[] = [
    { id: 'display', label: 'Anzeige', icon: Monitor, show: true },
    { id: 'family', label: 'Familie', icon: Users, show: canManage },
    { id: 'account', label: 'Konto', icon: KeyRound, show: true },
    { id: 'general', label: 'Allgemein', icon: SlidersHorizontal, show: advanced && canManage },
    { id: 'users', label: 'Logins', icon: Shield, show: advanced && isAdmin },
    { id: 'data', label: 'Daten', icon: Database, show: advanced && isAdmin },
  ];
  const visible = tabs.filter((t) => t.show).sort((a, b) => a.label.localeCompare(b.label, 'de'));
  // ausgeblendeter Reiter (z. B. „Erweitert“ ausgeschaltet) ⇒ wieder der erste
  const tab: Tab = visible.some((t) => t.id === chosen) ? chosen! : visible[0].id;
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
        <ProblemBanner onLook={() => setTab('family')} />
        {tab === 'display' && <DisplaySettings advanced={advanced && canManage} />}
        {tab === 'family' && <FamilySettings onCreateLogin={createLogin} />}
        {tab === 'account' && <AccountSettings advanced={advanced} />}
        {tab === 'general' && <GeneralSettings />}
        {tab === 'users' && <UsersSettings presetMember={presetMember} />}
        {tab === 'data' && <DataSettings />}
        <VersionInfo />
      </div>
    </div>
  );
}
