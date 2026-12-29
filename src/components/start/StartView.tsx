// Startseite. Am iPad mit Kalender die „Tafel“ (BoardView.tsx): Startkarte mit den Bereichen darunter, daneben Heute und Morgen – ohne Scrollen.
// Sonst (iPhone, Kalender aus, „Kompakt“): alle eingeschalteten Bereiche als Kacheln in drei Spalten (iPhone: eine),
// die in Lücken nachrücken. Leere Bereiche: eine leise Zeile am Ende.
import { useLayoutEffect, useRef, type ComponentType } from 'react';
import type { NavFeature } from '../../../shared/navOrder';
import { useApp } from '../../ctx';
import { useTimetables } from '../../hooks';
import { rowSpan } from '../../lib/start';
import { navItems } from '../nav';
import { ChoresTile, ContactsTile, ListsTile, SchoolTile, VacationTile } from './AreaTiles';
import { MusicTile } from './MusicTile';
import { BoardView } from './BoardView';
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

const ROW = 4; // px je Rasterzeile (start.css: grid-auto-rows)
const GAP = 16; // Abstand unter jeder Kachel (start.css: --space-lg)

/** Jede Kachel belegt so viele Rasterzeilen, wie sie hoch ist – neu, sobald sich ihre Höhe ändert */
function useMasonry(key: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const fit = (el: HTMLElement) => (el.style.gridRowEnd = `span ${rowSpan(el.offsetHeight, GAP, ROW)}`);
    const tiles = [...box.children] as HTMLElement[];
    tiles.forEach(fit);
    if (typeof ResizeObserver === 'undefined') return;
    // erst im nächsten Bild anpassen: sofort gesetzt meldet der Browser „ResizeObserver loop“ als Fehler
    const ro = new ResizeObserver((entries) => requestAnimationFrame(() => entries.forEach((e) => fit(e.target as HTMLElement))));
    tiles.forEach((t) => ro.observe(t));
    return () => ro.disconnect();
  }, [key]);
  return ref;
}

export function StartView() {
  const { settings, canManage, compact, prefs } = useApp();
  const plans = useTimetables();
  // dieselben Bereiche in derselben Reihenfolge wie in der Leiste
  const every = navItems(settings, canManage || (plans.data?.length ?? 0) > 0)
    .map((i) => i.v)
    .filter((v): v is NavFeature => v in TILES);
  // die Schule steht dann als Zeile in „Heute“, nicht als eigene Kachel
  const areas = every.filter((v) => !(v === 'school' && settings.features.calendar));
  // alles, was Kacheln hinzufügt oder wegnimmt (auch per Live-Sync von einem anderen Gerät) – sonst würde eine neue Kachel nicht vermessen
  const focus = settings.features.calendar && !compact && prefs.start !== 'compact';
  const cols = useMasonry(`${areas.join()}|${settings.features.calendar}|${prefs.start}|${focus}`);
  // am iPad mit Kalender die Tafel; die Bereiche stehen dort als Zeilen unter der Startkarte, die Musik als eigene Karte
  if (focus)
    return (
      <BoardView music={every.includes('home') && <MusicTile />}>
        {every
          .filter((a) => a !== 'home')
          .map((a) => {
            const T = TILES[a];
            return <T key={a} />;
          })}
      </BoardView>
    );
  return (
    // Spalten in einer eigenen Hülle: in der Scrollfläche selbst liefen sie bei fester Höhe seitlich hinaus
    <div className={`start scroll${compact ? ' compact' : ''}`}>
      <div className={`st-cols${prefs.start === 'compact' ? ' short' : ''}`} ref={cols}>
        {settings.features.calendar && <TodayTile max={3} />}
        {areas.map((a) => {
          const T = TILES[a];
          return <T key={a} />;
        })}
      </div>
    </div>
  );
}
