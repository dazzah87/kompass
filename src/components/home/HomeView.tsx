// Bereich „Musik“: ein Player wie eine kleine Musikanlage. iPad: links die Bühne (was läuft, Bedienung, AirPlay), rechts das
// Regal (Radio, Plex-Alben, Interpreten, Suche). Läuft der Nachrichtensender, steht rechts unter dem Regal „Kurz gemeldet“
// (das Regal gibt dafür Platz ab). iPhone: Regal oben, Meldungen darunter, schmale Player-Leiste unten.
import { useApp } from '../../ctx';
import { MiniPlayer } from './MiniPlayer';
import { News, newsStation } from './News';
import { Shelf } from './Shelf';
import { Stage } from './Stage';
import { usePlayer } from './usePlayer';
import '../../styles/home.css';

export function HomeView() {
  const { compact } = useApp();
  const p = usePlayer();
  const news = !!newsStation(p);
  return (
    <div className={`home${compact ? ' compact' : ''}${news ? ' has-news' : ''}`}>
      {!compact && <Stage />}
      {compact ? (
        <Shelf />
      ) : (
        <div className="home-main">
          <Shelf />
          <News p={p} />
        </div>
      )}
      {compact && <News p={p} />}
      {compact && <MiniPlayer />}
    </div>
  );
}
