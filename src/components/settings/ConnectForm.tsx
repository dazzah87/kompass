// Zugang verbinden (Kalender per CalDAV, Cookidoo, Plex): Rahmen des Formulars mit Fehlermeldung, „Verbinden“ und „Abbrechen“.
// Die Felder kommen von außen; hier steht nur, was überall gleich ist.
import type { ReactNode } from 'react';
import { errMsg } from '../../lib/mutationErrors';

interface Props {
  /** Was verbunden wird – nur für VoiceOver, sonst hießen alle Knöpfe gleich */
  what: string;
  /** Abfrage, die verbindet (useMutation) */
  add: { mutate: () => void; isPending: boolean; error: Error | null };
  /** Alle Felder brauchbar ausgefüllt? */
  ready: boolean;
  onCancel: () => void;
  children: ReactNode;
}

export function ConnectForm({ what, add, ready, onCancel, children }: Props) {
  return (
    <form
      className="note form-box set-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) add.mutate();
      }}
    >
      {children}
      {add.error && (
        <div className="note err" role="alert">
          {errMsg(add.error)}
        </div>
      )}
      <div className="row">
        <button
          className="btn sm"
          type="submit"
          aria-label={add.isPending ? undefined : `${what} verbinden`}
          disabled={!ready || add.isPending}
        >
          {add.isPending ? 'Verbinde …' : 'Verbinden'}
        </button>
        <button className="btn ghost sm" type="button" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}
