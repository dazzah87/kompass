// Bereich „Home“ (Vorschau, Beispieldaten): Musik steuern (Sonos und Radio) und sehen, wie lange
// Waschmaschine und Trockner noch laufen. Noch ohne Anbindung – zum Ansehen und Ausprobieren der Optik.
import { useNow } from '../../hooks';
import { Appliance } from './Appliance';
import { NowPlaying } from './NowPlaying';
import '../../styles/home.css';

export function HomeView() {
  const now = useNow(60_000);
  const at = (min: number) => new Date(+now + min * 60_000);
  return (
    <div className="home">
      <p className="home-preview" role="note">Vorschau mit Beispieldaten – noch nicht mit Sonos und Home Connect verbunden</p>
      <div className="home-grid">
        <NowPlaying />
        <section className="card home-devices" aria-labelledby="home-dev">
          <div className="card-head"><h2 id="home-dev" className="grow">Haushalt</h2></div>
          <Appliance kind="washer" name="Waschmaschine" state={{ kind: 'running', program: 'Baumwolle 40 °C', phase: 'Spülen', left: 72, total: 178, end: at(72) }} />
          <Appliance kind="dryer" name="Trockner" state={{ kind: 'done', since: at(-14) }} />
        </section>
      </div>
    </div>
  );
}
