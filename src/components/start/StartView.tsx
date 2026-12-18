// Startseite: alle eingeschalteten Bereiche auf einer Seite, jeder als kleine Kachel mit dem Wichtigsten.
// iPad mit Kalender: „Heute“ links groß, die übrigen Kacheln rechts untereinander, leere als leise Zeile am Ende.
// Ohne Kalender (und in der Kompakt-Ansicht) liegen die Kacheln in drei Spalten und rücken in Lücken nach.
// Die Uhr steht hier größer in der Kopfzeile, das Wetter als eigene Kachel (statt des kleinen Wetters oben).
import { useLayoutEffect, useRef, type ComponentType } from 'react';
import type { NavFeature } from '../../../shared/navOrder';
import { useApp } from '../../ctx';
import { useTimetables } from '../../hooks';
import { rowSpan } from '../../lib/start';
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

const ROW = 4; // px je Rasterzeile (start.css: grid-auto-rows)
const GAP = 16; // Abstand unter jeder Kachel (start.css: --space-lg)

/** Jede Kachel belegt so viele Rasterzeilen, wie sie hoch ist – neu, sobald sich ihre Höhe ändert */
function useMasonry(key: string, on: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    if (!on) {
      for (const t of box.children) (t as HTMLElement).style.gridRowEnd = '';
      return;
    }
    const fit = (el: HTMLElement) => (el.style.gridRowEnd = `span ${rowSpan(el.offsetHeight, GAP, ROW)}`);
    const tiles = [...box.children] as HTMLElement[];
    tiles.forEach(fit);
    if (typeof ResizeObserver === 'undefined') return;
    // erst im nächsten Bild anpassen: sofort gesetzt meldet der Browser „ResizeObserver loop“ als Fehler
    const ro = new ResizeObserver((entries) => requestAnimationFrame(() => entries.forEach((e) => fit(e.target as HTMLElement))));
    tiles.forEach((t) => ro.observe(t));
    return () => ro.disconnect();
  }, [key, on]);
  return ref;
}

export function StartView() {
  const { settings, canManage, compact, prefs } = useApp();
  const plans = useTimetables();
  // dieselben Bereiche in derselben Reihenfolge wie in der Leiste
  const areas = navItems(settings, canManage || (plans.data?.length ?? 0) > 0)
    .map((i) => i.v)
    .filter((v): v is NavFeature => v in TILES)
    // die Schule steht dann als Zeile in „Heute“, nicht als eigene Kachel
    .filter((v) => !(v === 'school' && settings.features.calendar));
  // alles, was Kacheln hinzufügt oder wegnimmt (auch per Live-Sync von einem anderen Gerät) – sonst würde eine neue Kachel nicht vermessen
  const focus = settings.features.calendar && !compact && prefs.start !== 'compact';
  const cols = useMasonry(`${areas.join()}|${settings.features.calendar}|${settings.features.weather}|${prefs.start}`, !focus);
  const rest = (
    <>
      {/* iPhone: Wetter steht oben in der Kopfzeile */}
      {settings.features.weather && !compact && <WeatherTile />}
      {areas.map((a) => {
        const T = TILES[a];
        return <T key={a} />;
      })}
    </>
  );
  return (
    // Spalten in einer eigenen Hülle: in der Scrollfläche selbst liefen sie bei fester Höhe seitlich hinaus
    <div className={`start scroll${compact ? ' compact' : ''}`}>
      <div className={`st-cols${prefs.start === 'compact' ? ' short' : ''}${focus ? ' focus' : ''}`} ref={cols}>
        {settings.features.calendar && <TodayTile max={compact || prefs.start === 'compact' ? 3 : 7} />}
        {focus ? <div className="st-side">{rest}</div> : rest}
      </div>
    </div>
  );
}
