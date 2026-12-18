// Kachel „Musik“: der kleine Player (was läuft, Play/Pause); Antippen öffnet die ganze Bühne.
import { MiniPlayer } from '../home/MiniPlayer';
import { NAV_ENTRY } from '../nav';
import { Tile } from './Tile';
import '../../styles/home.css';

export function MusicTile() {
  return (
    <Tile item={NAV_ENTRY.home}>
      <MiniPlayer />
    </Tile>
  );
}
