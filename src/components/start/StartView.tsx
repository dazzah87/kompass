// Entwurf Startseite: alle eingeschalteten Bereiche auf einer Seite, jeder als kleine Kachel mit dem Wichtigsten.
// Die Kacheln fließen in Spalten: hat „Heute“ wenig, rücken die nächsten Kacheln darunter nach. Die Uhr steht hier größer in
// der Kopfzeile, das Wetter als eigene Kachel (statt des kleinen Wetters oben).
import type { ComponentType } from 'react';
import type { NavFeature } from '../../../shared/navOrder';
import { useApp } from '../../ctx';
import { useTimetables } from '../../hooks';
import { navItems } from '../nav';
import { ChoresTile, ContactsTile, ListsTile, SchoolTile, VacationTile } from './AreaTiles';
import { MusicTile } from './MusicTile';
import { TodayTile } from './TodayTile';
import { WeatherTile } from './WeatherTile';
import '../../styles/start.css';

const TILES: Record<NavFeature, ComponentType> = {
  school: SchoolTile,
  chores: ChoresTile,
  lists: ListsTile,
  vacation: VacationTile,
  contacts: ContactsTile,
  home: MusicTile,
};

export function StartView() {
  const { settings, canManage, compact } = useApp();
  const plans = useTimetables();
  // dieselben Bereiche in derselben Reihenfolge wie in der Leiste
  const areas = navItems(settings, canManage || (plans.data?.length ?? 0) > 0)
    .map((i) => i.v)
    .filter((v): v is NavFeature => v in TILES);
  return (
    // Spalten in einer eigenen Hülle: in der Scrollfläche selbst liefen sie bei fester Höhe seitlich hinaus
    <div className={`start scroll${compact ? ' compact' : ''}`}>
      <div className="st-cols">
        <TodayTile max={compact ? 4 : 7} />
        {settings.features.weather && <WeatherTile />}
        {areas.map((a) => {
          const T = TILES[a];
          return <T key={a} />;
        })}
      </div>
    </div>
  );
}
