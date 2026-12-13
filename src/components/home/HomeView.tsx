// Bereich „Home“: Musik (Sonos-Räume oder Radio auf diesem Gerät) und Hausgeräte (Home Connect).
// Ohne Verbindungen läuft das Radio trotzdem – Eltern bekommen einen Direktlink, wo sie Sonos und Home Connect verbinden.
import { useApp } from '../../ctx';
import { useAppliances, useHomeStatus, useNow } from '../../hooks';
import { ApplianceCard } from './Appliance';
import { NowPlaying } from './NowPlaying';
import '../../styles/home.css';

export function HomeView() {
  const { canManage } = useApp();
  const status = useHomeStatus();
  const hc = status.data?.homeConnect;
  const list = useAppliances(!!hc?.connected);
  const now = useNow(30_000);
  const apps = list.data ?? [];
  const nothing = status.data && !status.data.sonos.connected && !hc?.connected;
  return (
    <div className="home">
      {nothing && canManage && <p className="home-note" role="note">Sonos und Home Connect verbinden: <a href="#/settings?tab=features&card=home">Einstellungen → HomeKit</a></p>}
      <div className="home-grid">
        <NowPlaying sonosOn={!!status.data?.sonos.connected} />
        {hc?.connected && (
          <section className="card home-devices" aria-labelledby="home-dev">
            <div className="card-head"><h2 id="home-dev" className="grow">Haushalt</h2></div>
            {apps.map((a) => <ApplianceCard key={a.id} a={a} now={now.getTime()} />)}
            {!apps.length && <p className="muted u-my-5">{list.isPending ? 'Lade …' : hc.error ?? 'Keine Waschmaschine und kein Trockner im Konto gefunden.'}</p>}
            {!!apps.length && hc.error && <p className="note">{hc.error}</p>}
          </section>
        )}
      </div>
    </div>
  );
}
