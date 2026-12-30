// Schild „Getrennt · Stand 11:20“: Der Kompass-Rechner ist nicht erreichbar (Server aus, WLAN weg, unterwegs Tailscale aus), die App zeigt den letzten
// Stand weiter. Antippen erklärt es. Erst nach 5 s ohne Verbindung – ein kurzes Update/Neustarten des Dienstes soll nicht aufblinken.
import { useEffect, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { usePopoverAnchor } from '../../hooks';
import { REACH_HINT, lastContact, standShort, standText } from '../../lib/contact';
import { Popover } from '../overlays';

export function OfflineChip({ online }: { online: boolean }) {
  const [show, setShow] = useState(false);
  const pop = usePopoverAnchor();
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
  const stand = standShort(lastContact(), Date.now());
  return (
    <>
      <button
        type="button"
        className="offline-chip press"
        onPointerDown={pop.onPointerDown}
        onClick={pop.toggle}
        aria-expanded={!!pop.anchor}
        aria-label={`Getrennt · ${stand}`}
      >
        <CloudOff size={20} aria-hidden />
        <span>
          Getrennt<span className="offline-when"> · {stand}</span>
        </span>
      </button>
      {pop.anchor && (
        <Popover anchor={pop.anchor} onClose={pop.close} className="offline-pop">
          <b>Keine Verbindung zum Kompass-Rechner</b>
          <p>
            {standText(lastContact(), Date.now())}. {REACH_HINT} Ändern geht wieder, sobald er erreichbar ist.
          </p>
        </Popover>
      )}
    </>
  );
}
