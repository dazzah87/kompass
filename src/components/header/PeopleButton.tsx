import { Users } from 'lucide-react';
import { useApp } from '../../ctx';
import { usePopoverAnchor } from '../../hooks';
import { Popover } from '../overlays';
import { FamilyBar } from './FamilyBar';

/** iPhone: Personen-Filter hinter einem Knopf – in jedem Bereich gleich. In Messing, solange jemand gefiltert ist. */
export function PeopleButton() {
  const { filter } = useApp();
  const people = usePopoverAnchor();
  return (
    <>
      <button
        className={`ctl press people-btn${filter.length ? ' hl' : ''}`}
        onPointerDown={people.onPointerDown}
        onClick={people.toggle}
        aria-label={filter.length ? 'Personen – gefiltert' : 'Personen'}
        aria-expanded={!!people.anchor}
      >
        <Users size={20} />
      </button>
      {people.anchor && (
        <Popover anchor={people.anchor} onClose={people.close}>
          <FamilyBar />
        </Popover>
      )}
    </>
  );
}
