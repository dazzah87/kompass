import { KIOSK_STEPS } from '../lib/kiosk';
import { Modal } from './ui';

/** Anleitung „Wand-iPad einrichten“: beim ersten Start am Wand-iPad und jederzeit unter Einstellungen → Kinder */
export function KioskGuide({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Wand-iPad einrichten" onClose={onClose}>
      <p className="hint u-mt-0">Fünf Schritte, damit Kompass als Familien-Display den ganzen Tag läuft.</p>
      <ol className="kiosk-steps">
        {KIOSK_STEPS.map((s) => (
          <li key={s.title}>
            <b>{s.title}</b>
            <span className="hint">{s.how}</span>
          </li>
        ))}
      </ol>
      <div className="row sp">
        <span />
        <button className="btn" onClick={onClose}>
          Fertig
        </button>
      </div>
    </Modal>
  );
}
