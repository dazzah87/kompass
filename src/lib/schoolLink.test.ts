import { describe, expect, it } from 'vitest';
import type { Member } from '../../shared/types';
import { editTarget, schoolEditLink } from './schoolLink';

const m = (id: string): Member => ({ id, name: id, color: '#ffffff', emoji: '🙂' });

describe('Sprung in den Stundenplan-Editor', () => {
  it('Link und Rückweg passen zusammen', () => {
    expect(editTarget(schoolEditLink('m-3'), [m('m-1'), m('m-3')])?.id).toBe('m-3');
  });
  it('wartet, solange die Personen noch nicht geladen sind', () => {
    expect(editTarget(schoolEditLink('m-3'), [])).toBeUndefined();
  });
  it('ohne oder mit unbekannter Person: niemand', () => {
    expect(editTarget('#/school', [m('m-1')])).toBeNull();
    expect(editTarget(schoolEditLink('weg'), [m('m-1')])).toBeNull();
    expect(editTarget('', [])).toBeNull();
  });
});
