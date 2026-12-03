import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link2, Plus } from 'lucide-react';
import { MAX_CALENDARS_PER_MEMBER } from '../../../shared/types';
import { REPO_URL } from '../../../shared/app';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useCalendars, useSyncAccounts, useSyncStatus } from '../../hooks';
import { CalendarRow } from './CalendarRow';
import { CaldavForm } from './CaldavForm';
import { IcsForm, type Real } from './IcsForm';
import { SyncAccountRow } from './SyncAccountRow';
import { errMsg } from './common';

type Mode = 'choose' | 'icloud' | 'caldav' | 'ics' | null;

/**
 * Kalender-Konten einer Person (max. 5).
 * Google/Outlook per Anmeldung und iCloud per App-Passwort: lesen + schreiben, Aenderungen in ~1 Minute.
 * iCal-Link: nur lesen.
 */
export function CalendarAccounts({ memberId, startOpen = false }: { memberId: string | null; startOpen?: boolean }) {
  const { isAdmin, members, toast } = useApp();
  const qc = useQueryClient();
  // Link-Kalender einer anderen Person zuordnen
  const move = useMutation({
    mutationFn: (v: { id: string; memberId: string | null }) => api.updateCalendar(v.id, { memberId: v.memberId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] })),
    onError: (e) => toast({ text: errMsg(e) }),
  });
  const cals = useCalendars();
  const accs = useSyncAccounts();
  const status = useSyncStatus();
  const links = (cals.data ?? []).filter((c) => c.memberId === memberId && c.provider !== 'demo');
  const synced = (accs.data ?? []).filter((a) => a.memberId === memberId);
  const [mode, setMode] = useState<Mode>(startOpen ? 'choose' : null);
  const [linkFor, setLinkFor] = useState<Real>('ics');
  const readOnly = (p: Real) => { setLinkFor(p); setMode('ics'); };
  const used = links.length + synced.length;
  const full = used >= MAX_CALENDARS_PER_MEMBER;
  const close = () => setMode(null);
  const missing = status.data && (!status.data.google || !status.data.microsoft);

  return (
    <div>
      {synced.map((a) => <SyncAccountRow key={a.id} a={a} />)}
      {links.map((c) => <CalendarRow key={c.id} c={c} extra={(
        <select className="inline-input" aria-label="Gehört zu" value={c.memberId ?? ''} style={{ maxWidth: 130 }} onChange={(e) => move.mutate({ id: c.id, memberId: e.target.value || null })}>
          <option value="">Familie</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      )} />)}
      {used === 0 && !mode && <p className="hint">Noch kein Kalender verbunden – Termine können trotzdem im Dashboard eingetragen werden.</p>}
      {!mode && !full && <button className="btn ghost sm" onClick={() => setMode('choose')}><Plus size={16} /> Kalender verbinden ({used}/{MAX_CALENDARS_PER_MEMBER})</button>}
      {full && <p className="hint">Maximal {MAX_CALENDARS_PER_MEMBER} Konten pro Person erreicht.</p>}
      {mode === 'choose' && (
        <div className="note form-box">
          <p className="hint">Termine erscheinen hier und neue Termine aus Kompass landen direkt im Kalender – auch am Handy.</p>
          <div className="connect-grid">
            <ConnectButton ok={status.data?.google} href={api.connectUrl('google', memberId)} onReadOnly={() => readOnly('google')} label="Google / Gmail" cls="google" short="G" />
            <ConnectButton ok={status.data?.microsoft} href={api.connectUrl('microsoft', memberId)} onReadOnly={() => readOnly('outlook')} label="Outlook / Hotmail" cls="outlook" short="O" />
            <button className="btn ghost connect" onClick={() => setMode('icloud')}><span className="prov icloud">iC</span> iCloud</button>
            <button className="btn ghost connect" onClick={() => setMode('caldav')}><span className="prov ics">📅</span> Anderer (CalDAV)</button>
          </div>
          {missing && (
            <p className="hint">
              „nur lesen“ = Termine erscheinen in Kompass, neue Termine aus Kompass landen aber noch nicht in Google/Outlook.
              Für Lesen + Schreiben {isAdmin
                ? <>einmalig den Zugang einrichten: <a href={`${REPO_URL}/blob/main/docs/SYNC.md`} target="_blank" rel="noreferrer">Anleitung</a> (Weiterleitungs-Adressen <code>{status.data!.redirect.google}</code> und <code>{status.data!.redirect.microsoft}</code>).</>
                : 'muss der Admin einmalig einen Zugang einrichten.'}
            </p>
          )}
          <div className="row">
            <button className="btn ghost sm" onClick={() => readOnly('ics')}><Link2 size={15} /> Anderer Kalender-Link</button>
            <button className="btn ghost sm" onClick={close}>Abbrechen</button>
          </div>
        </div>
      )}
      {(mode === 'icloud' || mode === 'caldav') && <CaldavForm memberId={memberId} icloud={mode === 'icloud'} onDone={close} />}
      {mode === 'ics' && <IcsForm key={linkFor} memberId={memberId} initial={linkFor} onDone={close} />}
    </div>
  );
}

/** Eingerichtet: Anmeldung beim Anbieter (lesen + schreiben). Sonst: direkt zum Link-Formular dieses Anbieters (nur lesen). */
function ConnectButton({ ok, href, onReadOnly, label, cls, short }: { ok?: boolean; href: string; onReadOnly: () => void; label: string; cls: string; short: string }) {
  const icon = <span className={`prov ${cls}`}>{short}</span>;
  return ok
    ? <a className="btn ghost connect" href={href}>{icon} {label}</a>
    : <button className="btn ghost connect" onClick={onReadOnly}>{icon}<span className="grow">{label}<small className="ro">nur lesen</small></span></button>;
}
