// Bereich „Musik“: ein Player wie eine kleine Musikanlage. iPad: links die Bühne (was läuft, Bedienung, AirPlay), rechts das
// Regal (Radio, Plex-Alben, Interpreten, Suche). Läuft der Nachrichtensender und ist der Reiter Radio offen, steht rechts unter dem Regal „Kurz gemeldet“
// (das Regal gibt dafür Platz ab). iPhone: Regal oben, Meldungen darunter, schmale Player-Leiste unten.
import { useState } from 'react';
import { useApp } from '../../../ctx';
import { MiniPlayer } from './MiniPlayer';
import { News, newsStation } from '../../news/News';
import { Shelf } from './Shelf';
import { Stage } from './Stage';
import { usePlayer } from './usePlayer';
import '../../../styles/home.css';
import '../../../styles/home-radio.css';

export function HomeView() {
  const { compact } = useApp();
  const p = usePlayer();
  const [radioTab, setRadioTab] = useState(true);
  const news = !!newsStation(p) && radioTab;
  return (
    <div className={`home${compact ? ' compact' : ''}${news ? ' has-news' : ''}`}>
      {!compact && <Stage />}
      {compact ? (
        <Shelf onRadio={setRadioTab} />
      ) : (
        <div className="home-main">
          <Shelf onRadio={setRadioTab} />
          {radioTab && <News p={p} />}
        </div>
      )}
      {compact && radioTab && <News p={p} />}
      {compact && <MiniPlayer />}
    </div>
  );
}
