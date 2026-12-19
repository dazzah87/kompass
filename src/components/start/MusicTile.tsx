// Kachel „Musik“: der kleine Player (was läuft, Play/Pause); Antippen öffnet die ganze Bühne. Nichts zum Abspielen ⇒ eine Zeile.
import { MiniPlayer } from '../../addons/music/ui/MiniPlayer';
import { usePlayer } from '../../addons/music/ui/usePlayer';
import { NAV_ENTRY } from '../nav';
import { Tile } from './Tile';
import '../../styles/home.css';

export function MusicTile() {
  const p = usePlayer();
  // ohne zuletzt gehörten Sender gibt es nichts abzuspielen: dann nur eine leise Zeile
  return (
    <Tile item={NAV_ENTRY.home} idle={p.title || p.last ? undefined : 'nichts läuft'}>
      <MiniPlayer />
    </Tile>
  );
}
