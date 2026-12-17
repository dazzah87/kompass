// Startseite: Eltern-PIN (Wand-iPad), Suche und Einstellungen – die Kopfzeile der App ist hier ausgeblendet.
import { Search, Settings as Gear } from 'lucide-react';
import { useApp } from '../../ctx';
import { useProblems } from '../../hooks';
import { ParentChip } from '../header/ParentChip';

export function BoardTools() {
  const { me, canManage, openSearch, toggleSettings } = useApp();
  const problems = useProblems(canManage);
  return (
    <div className="hb-tools">
      {me.role === 'display' && <ParentChip />}
      <button className="hb-icon press" onClick={openSearch} aria-label="Suche">
        <Search size={20} />
      </button>
      <button
        className={`hb-icon press${problems.length ? ' has-dot' : ''}`}
        onClick={toggleSettings}
        aria-label={problems.length ? 'Einstellungen – etwas klappt nicht' : 'Einstellungen'}
      >
        <Gear size={20} />
      </button>
    </div>
  );
}
