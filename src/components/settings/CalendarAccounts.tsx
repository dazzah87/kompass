import { useState } from 'react';
import { CalendarDays, Link2, Plus } from 'lucide-react';
import { MAX_CALENDARS_PER_MEMBER, type Member } from '../../../shared/types';
import { REPO_URL } from '../../../shared/app';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useCalendars, useSyncAccounts, useSyncStatus } from '../../hooks';
import { Face, cssVars } from '../ui';
import { CalendarRow } from './CalendarRow';
import { CalendarWho } from './CalendarWho';
import { CaldavForm } from './CaldavForm';
import { IcsForm, type Real } from './IcsForm';
import { SyncAccountRow } from './SyncAccountRow';

type Mode = 'choose' | 'icloud' | 'caldav' | 'ics' | null;

/**
 * Kalender-Konten einer Person (max. 5).
 * Google/Outlook per Anmeldung und iCloud per App-Passwort: lesen + schreiben, Aenderungen in ~1 Minute.
 * iCal-Link: nur lesen.
 */
export function CalendarAccounts({
  memberId,
  startOpen = false,
  person,
}: {
  memberId: string | null;
  startOpen?: boolean;
  /** Name der Person: „Verbinden“ steht dann rechts daneben statt darunter */
  person?: Member;
}) {
  const { isAdmin } = useApp();
  const cals = useCalendars();
  const accs = useSyncAccounts();
  const status = useSyncStatus();
  const links = (cals.data ?? []).filter((c) => c.memberId === memberId && c.provider !== 'demo');
  const synced = (accs.data ?? []).filter((a) => a.memberId === memberId);
  const [mode, setMode] = useState<Mode>(startOpen ? 'choose' : null);
  const [linkFor, setLinkFor] = useState<Real>('ics');
  const readOnly = (p: Real) => {
    setLinkFor(p);
    setMode('ics');
  };
  const used = links.length + synced.length;
  const full = used >= MAX_CALENDARS_PER_MEMBER;
  const close = () => setMode(null);
  const missing = status.data && (!status.data.google || !status.data.microsoft);
  // Anbieter ohne eingerichteten Zugang (nur lesen) – der Hinweis oben verspricht dann nur, was für alle gilt
  const readOnlyNames = status.data
    ? [!status.data.google && 'Google', !status.data.microsoft && 'Outlook'].filter(Boolean).join(' und ')
    : '';

  const connect = !mode && !full && (
    <button className="btn ghost sm" aria-label="Kalender verbinden" onClick={() => setMode('choose')}>
      <Plus size={16} /> {person ? 'Verbinden' : 'Kalender verbinden'}
    </button>
  );

  return (
    <div>
      {person && (
        <div className="cal-person-head">
          <span className="avatar" style={cssVars({ '--s': '40px', '--c': person.color })}>
            <Face member={person} />
          </span>
          <div className="grow">
            <h3>{person.name}</h3>
            {used === 0 && !mode && <span className="hint">Noch kein Kalender</span>}
          </div>
          {connect}
        </div>
      )}
      {synced.map((a) => (
        <SyncAccountRow key={a.id} a={a} />
      ))}
      {links.map((c) => (
        <CalendarRow key={c.id} c={c} below={<CalendarWho c={c} />} />
      ))}
      {!person && connect}
      {full && <p className="hint">Mehr als {MAX_CALENDARS_PER_MEMBER} Kalender gehen nicht.</p>}
      {mode === 'choose' && (
        <div className="note form-box set-form">
          <p className="hint">
            {missing
              ? 'Termine erscheinen hier in deiner Farbe. Bei iCloud und CalDAV landen neue Termine aus Kompass auch direkt in deinem Kalender – auch am Handy.'
              : 'Termine erscheinen hier und neue Termine aus Kompass landen direkt im Kalender – auch am Handy.'}
          </p>
          <div className="connect-grid">
            <ConnectButton
              ok={status.data?.google}
              href={api.connectUrl('google', memberId)}
              onReadOnly={() => readOnly('google')}
              label="Google / Gmail"
              cls="google"
              short="G"
            />
            <ConnectButton
              ok={status.data?.microsoft}
              href={api.connectUrl('microsoft', memberId)}
              onReadOnly={() => readOnly('outlook')}
              label="Outlook / Hotmail"
              cls="outlook"
              short="O"
            />
            <button className="btn ghost connect" onClick={() => setMode('icloud')}>
              <span className="prov icloud">iC</span> iCloud
            </button>
            <button className="btn ghost connect" onClick={() => setMode('caldav')}>
              <span className="prov ics">
                <CalendarDays size={16} aria-hidden />
              </span>{' '}
              Anderer (CalDAV)
            </button>
          </div>
          {missing && (
            <p className="hint">
              „nur lesen“: Termine aus {readOnlyNames} erscheinen in Kompass, neue Termine aus Kompass landen aber nicht dort. Damit sie
              auch dort landen,{' '}
              {isAdmin ? (
                <>
                  einmalig den Zugang einrichten:{' '}
                  <a href={`${REPO_URL}/blob/main/docs/SYNC.md`} target="_blank" rel="noreferrer">
                    Anleitung
                  </a>{' '}
                  (Weiterleitungs-Adressen <code>{status.data!.redirect.google}</code> und <code>{status.data!.redirect.microsoft}</code>).
                </>
              ) : (
                'muss der Verwalter einmalig einen Zugang einrichten.'
              )}
            </p>
          )}
          <div className="row">
            <button className="btn ghost sm" onClick={() => readOnly('ics')}>
              <Link2 size={16} /> Anderer Kalender-Link
            </button>
            {/* In der Ersteinrichtung schließt „Fertig“ unten – ein zweiter Ausgang im Kasten verwirrt nur */}
            {!startOpen && (
              <button className="btn ghost sm" onClick={close}>
                Abbrechen
              </button>
            )}
          </div>
        </div>
      )}
      {(mode === 'icloud' || mode === 'caldav') && <CaldavForm memberId={memberId} icloud={mode === 'icloud'} onDone={close} />}
      {mode === 'ics' && <IcsForm key={linkFor} memberId={memberId} initial={linkFor} onDone={close} />}
    </div>
  );
}

/** Eingerichtet: Anmeldung beim Anbieter (lesen + schreiben). Sonst: direkt zum Link-Formular dieses Anbieters (nur lesen). */
function ConnectButton({
  ok,
  href,
  onReadOnly,
  label,
  cls,
  short,
}: {
  ok?: boolean;
  href: string;
  onReadOnly: () => void;
  label: string;
  cls: string;
  short: string;
}) {
  const icon = <span className={`prov ${cls}`}>{short}</span>;
  return ok ? (
    <a className="btn ghost connect" href={href}>
      {icon} {label}
    </a>
  ) : (
    <button className="btn ghost connect" onClick={onReadOnly}>
      {icon}
      <span className="grow">
        {label}
        <small className="ro">nur lesen</small>
      </span>
    </button>
  );
}
