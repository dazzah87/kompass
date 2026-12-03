import { useState } from 'react';
import { Link2, Plus } from 'lucide-react';
import { MAX_CALENDARS_PER_MEMBER } from '../../../shared/types';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useCalendars, useSyncAccounts, useSyncStatus } from '../../hooks';
import { CalendarRow } from './CalendarRow';
import { CaldavForm } from './CaldavForm';
import { IcsForm } from './IcsForm';
import { SyncAccountRow } from './SyncAccountRow';

type Mode = 'choose' | 'icloud' | 'caldav' | 'ics' | null;

/**
 * Kalender-Konten einer Person (max. 5).
 * Google/Outlook per Anmeldung und iCloud per App-Passwort: lesen + schreiben, Aenderungen in ~1 Minute.
 * iCal-Link: nur lesen.
 */
export function CalendarAccounts({ memberId, startOpen = false }: { memberId: string | null; startOpen?: boolean }) {
  const { isAdmin } = useApp();
  const cals = useCalendars();
  const accs = useSyncAccounts();
  const status = useSyncStatus();
  const links = (cals.data ?? []).filter((c) => c.memberId === memberId && c.provider !== 'demo');
  const synced = (accs.data ?? []).filter((a) => a.memberId === memberId);
  const [mode, setMode] = useState<Mode>(startOpen ? 'choose' : null);
  const used = links.length + synced.length;
  const full = used >= MAX_CALENDARS_PER_MEMBER;
  const close = () => setMode(null);
  const missing = status.data && (!status.data.google || !status.data.microsoft);

  return (
    <div>
      {synced.map((a) => <SyncAccountRow key={a.id} a={a} />)}
      {links.map((c) => <CalendarRow key={c.id} c={c} />)}
      {used === 0 && !mode && <p className="hint">Noch kein Kalender verbunden – Termine können trotzdem im Dashboard eingetragen werden.</p>}
      {!mode && !full && <button className="btn ghost sm" onClick={() => setMode('choose')}><Plus size={16} /> Kalender verbinden ({used}/{MAX_CALENDARS_PER_MEMBER})</button>}
      {full && <p className="hint">Maximal {MAX_CALENDARS_PER_MEMBER} Konten pro Person erreicht.</p>}
      {mode === 'choose' && (
        <div className="note form-box">
          <p className="hint">Termine erscheinen hier und neue Termine aus Kompass landen direkt im Kalender – auch am Handy.</p>
          <div className="connect-grid">
            <ConnectButton ok={status.data?.google} href={api.connectUrl('google', memberId)} label="Google / Gmail" cls="google" short="G" />
            <ConnectButton ok={status.data?.microsoft} href={api.connectUrl('microsoft', memberId)} label="Outlook / Hotmail" cls="outlook" short="O" />
            <button className="btn ghost connect" onClick={() => setMode('icloud')}><span className="prov icloud">iC</span> iCloud</button>
            <button className="btn ghost connect" onClick={() => setMode('caldav')}><span className="prov ics">📅</span> Anderer (CalDAV)</button>
          </div>
          {missing && (
            <p className="hint">
              Ausgegraut = auf dem Server noch nicht eingerichtet{isAdmin ? <> (Anleitung: docs/SYNC.md; Weiterleitungs-Adressen <code>{status.data!.redirect.google}</code> und <code>{status.data!.redirect.microsoft}</code>)</> : ' – bitte den Admin fragen'}.
              Bis dahin geht „nur lesen“ per Link.
            </p>
          )}
          <div className="row">
            <button className="btn ghost sm" onClick={() => setMode('ics')}><Link2 size={15} /> Nur lesen per Link</button>
            <button className="btn ghost sm" onClick={close}>Abbrechen</button>
          </div>
        </div>
      )}
      {(mode === 'icloud' || mode === 'caldav') && <CaldavForm memberId={memberId} icloud={mode === 'icloud'} onDone={close} />}
      {mode === 'ics' && <IcsForm memberId={memberId} onDone={close} />}
    </div>
  );
}

function ConnectButton({ ok, href, label, cls, short }: { ok?: boolean; href: string; label: string; cls: string; short: string }) {
  const inner = <><span className={`prov ${cls}`}>{short}</span> {label}</>;
  return ok ? <a className="btn ghost connect" href={href}>{inner}</a> : <button className="btn ghost connect" disabled>{inner}</button>;
}
