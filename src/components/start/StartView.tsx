// Entwurf Startseite: alle eingeschalteten Bereiche auf einer Seite, jeder als kleine Kachel mit dem Wichtigsten.
// Uhrzeit, Datum und Wetter stehen nur in der Kopfzeile. Zwei Entwürfe: A = Kacheln, B = „Heute“ groß, Rest als ruhige Liste
// (Umschalten im Entwurf: localStorage pk.startDraft = 'b').
import type { ComponentType } from 'react';
import type { NavFeature } from '../../../shared/navOrder';
import { useApp } from '../../ctx';
import { useTimetables } from '../../hooks';
import { navItems } from '../nav';
import { ChoresTile, ContactsTile, ListsTile, SchoolTile, VacationTile } from './AreaTiles';
import { MusicTile } from './MusicTile';
import { TodayTile } from './TodayTile';
import '../../styles/start.css';

const TILES: Record<NavFeature, ComponentType> = {
  school: SchoolTile,
  chores: ChoresTile,
  lists: ListsTile,
  vacation: VacationTile,
  contacts: ContactsTile,
  home: MusicTile,
};

const draft = () => {
  try {
    return localStorage.getItem('pk.startDraft') === 'b' ? 'b' : 'a';
  } catch {
    return 'a';
  }
};

export function StartView() {
  const { settings, canManage, compact } = useApp();
  const plans = useTimetables();
  // dieselben Bereiche in derselben Reihenfolge wie in der Leiste
  const areas = navItems(settings, canManage || (plans.data?.length ?? 0) > 0)
    .map((i) => i.v)
    .filter((v): v is NavFeature => v in TILES);
  // B am iPad: „Heute“ steht fest, nur die Liste rechts scrollt
  const split = draft() === 'b' && !compact;
  return (
    <div className={`start draft-${draft()}${compact ? ' compact' : ''}${split ? '' : ' scroll'}`}>
      <TodayTile max={compact ? 4 : 7} />
      <div className={`st-rest${split ? ' scroll' : ''}`}>
        {areas.map((a) => {
          const T = TILES[a];
          return <T key={a} />;
        })}
      </div>
    </div>
  );
}
