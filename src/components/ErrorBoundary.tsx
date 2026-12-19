import { Component, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { APP_VERSION } from '../../shared/app';
import { api } from '../api';
import { AUTO_RELOAD_S, crashFilter, crashReport } from '../lib/crash';
import { SNAPSHOT_KEY } from '../lib/snapshot';

const shouldSend = crashFilter();

/** Absturz an den Kompass-Rechner melden (Server-Log); klappt das nicht, bleibt es still */
export function reportCrash(err: unknown, area: string) {
  const r = crashReport(err, area, APP_VERSION);
  if (shouldSend(r)) api.clientError(r).catch(() => undefined);
}

type Props = { area: string; children: ReactNode; onHome?: () => void };

/** Fehlergrenze: statt weißer Seite ein Hinweis mit „Neu laden“; nach AUTO_RELOAD_S Sekunden lädt die Seite selbst neu
 *  (Wand-iPad heilt sich ohne Hilfe). Ein Bereich stürzt allein ab – Leiste und Kopfzeile bleiben bedienbar. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  private timer?: ReturnType<typeof setTimeout>;

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(err: unknown) {
    reportCrash(err, this.props.area);
    // ein gemerkter Stand mit unpassenden Daten darf nicht nach jedem Neuladen wieder abstürzen
    try {
      localStorage.removeItem(SNAPSHOT_KEY);
    } catch {
      /* egal */
    }
    this.timer = setTimeout(() => location.reload(), AUTO_RELOAD_S * 1000);
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
  }

  private home = () => {
    clearTimeout(this.timer);
    this.setState({ failed: false });
    this.props.onHome?.();
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <b>Hier hat etwas nicht geklappt.</b>
        <p className="hint">
          Kompass hat den Fehler notiert. Neu laden hilft meistens – sonst passiert es in {AUTO_RELOAD_S} Sekunden von selbst.
        </p>
        <div className="row">
          <button className="btn press" onClick={() => location.reload()}>
            <RefreshCw size={20} /> Neu laden
          </button>
          {this.props.onHome && (
            <button className="btn ghost press" onClick={this.home}>
              Zur Startansicht
            </button>
          )}
        </div>
      </div>
    );
  }
}
