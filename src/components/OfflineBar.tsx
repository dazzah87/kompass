// Hinweis, wenn der Kompass-Rechner nicht erreichbar ist (Server aus, WLAN weg, unterwegs Tailscale aus): die App zeigt den letzten Stand weiter.
// Erst nach 5 s ohne Verbindung – ein kurzes Update/Neustarten des Dienstes soll nicht aufblinken.
import { useEffect, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { REACH_HINT, lastContact, standText } from '../lib/contact';

export function OfflineBar({ online }: { online: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (online) {
      setShow(false);
      return;
    }
    const t = window.setTimeout(() => setShow(true), 5000);
    return () => clearTimeout(t);
  }, [online]);
  useEffect(() => {
    if (show) document.ariaNotify?.(`Keine Verbindung zum Kompass-Rechner – ${standText(lastContact(), Date.now())}.`);
  }, [show]);
  if (!show) return null;
  return (
    <div className="offline-bar u-stripe-l">
      <CloudOff size={20} aria-hidden />
      <span>
        <b>Keine Verbindung zum Kompass-Rechner</b> – {standText(lastContact(), Date.now())}. {REACH_HINT} Ändern geht wieder, sobald er
        erreichbar ist.
      </span>
    </div>
  );
}
