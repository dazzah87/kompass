// Bereich „Musik“: ein Player wie eine kleine Musikanlage. iPad: links die Bühne (was läuft, Bedienung, AirPlay), rechts das
// Regal (Radio, Plex-Alben, Interpreten, Listen, Suche). iPhone: Regal oben, schmale Player-Leiste unten.
import { useApp } from '../../ctx';
import { MiniPlayer } from './MiniPlayer';
import { Shelf } from './Shelf';
import { Stage } from './Stage';
import '../../styles/home.css';

export function HomeView() {
  const { compact } = useApp();
  return (
    <div className={`home${compact ? ' compact' : ''}`}>
      {!compact && <Stage />}
      <Shelf />
      {compact && <MiniPlayer />}
    </div>
  );
}
