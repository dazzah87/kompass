// Einstellungen → Konto: Kompass aufs Handy holen – QR-Code, „Zum Home-Bildschirm“, Erinnerungen einschalten.
import { useMemo } from 'react';
import { Share, SquarePlus } from 'lucide-react';
import { currentEnv } from '../../lib/push';
import { qrPath } from '../../lib/qr';
import { Card } from './common';

const SCAN = (
  <>
    Mit der <b>Kamera</b> den Code scannen und den Link in <b>Safari</b> öffnen.
  </>
);
const STEPS = [
  <>
    Unten auf <b>Teilen</b> <Share size={16} className="inline-ico" /> tippen, dann <b>„Zum Home-Bildschirm“</b>{' '}
    <SquarePlus size={16} className="inline-ico" />.
  </>,
  <>
    Kompass vom <b>Home-Bildschirm</b> öffnen und anmelden.
  </>,
  <>
    Unter Einstellungen → Konto → <b>Erinnerungen</b> auf „Einschalten“ tippen und erlauben.
  </>,
];

export function PhoneSetup() {
  const env = currentEnv();
  const url = location.origin;
  const qr = useMemo(() => qrPath(url), [url]);
  // Schon als App auf dem Handy: nichts mehr zu tun
  if (env.ios && env.standalone) return null;
  const onPhone = env.ios || /Android/.test(navigator.userAgent);
  return (
    <Card title="Kompass aufs Handy" hint="Einmal pro Handy, dauert eine Minute.">
      <div className="phone-setup">
        {!onPhone && (
          <svg className="qr" viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`} role="img" aria-label={`QR-Code für ${url}`} data-testid="qr">
            <rect x={-2} y={-2} width={qr.size + 4} height={qr.size + 4} fill="#fff" />
            <path d={qr.d} fill="#000" shapeRendering="crispEdges" />
          </svg>
        )}
        <ol className="num-steps">
          {(onPhone ? STEPS : [SCAN, ...STEPS]).map((text, i) => (
            <li key={i}>
              <span className="n">{i + 1}</span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </div>
      {!env.secure && (
        <div className="note warn">
          Diese Adresse beginnt nicht mit https:// – Installation und Erinnerungen klappen nur über die https-Adresse (Tailscale). Den Code
          bitte von dort aus zeigen.
        </div>
      )}
    </Card>
  );
}
