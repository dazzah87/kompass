import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { MAX_CALENDARS_PER_MEMBER, type CalendarProvider, type CalendarSource } from '../../../shared/types';
import { api } from '../../api';
import { useCalendars } from '../../hooks';
import { fmt } from '../../lib/date';
import { Switch } from '../ui';
import { errMsg } from './common';

export const PROVIDER: Record<CalendarProvider, { label: string; short: string }> = {
  google: { label: 'Gmail / Google', short: 'G' },
  outlook: { label: 'Hotmail / Outlook', short: 'O' },
  ics: { label: 'Anderer (iCal)', short: '📅' },
  demo: { label: 'Beispieldaten', short: 'D' },
};

const HELP: Record<string, ReactNode> = {
  google: <>Am Rechner <b>calendar.google.com</b> öffnen → ⚙️ Einstellungen → links den Kalender wählen → „Kalender integrieren“ → <b>„Geheime Adresse im iCal-Format“</b> kopieren.</>,
  outlook: <>Am Rechner <b>outlook.live.com</b> öffnen → ⚙️ Einstellungen → Kalender → Freigegebene Kalender → „Kalender veröffentlichen“ → Kalender wählen, „Alle Details anzeigen“ → Veröffentlichen → <b>ICS-Link</b> kopieren.</>,
  ics: <>Jeder Kalender mit einem <b>https://</b>- oder <b>webcal://</b>-Link (.ics), z. B. Schulferien oder Vereinskalender.</>,
};

export function CalendarRow({ c, extra }: { c: CalendarSource; extra?: ReactNode }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] }));
  const upd = useMutation({ mutationFn: (enabled: boolean) => api.updateCalendar(c.id, { enabled }), onSuccess: refresh });
  const del = useMutation({ mutationFn: () => api.deleteCalendar(c.id), onSuccess: refresh });
  return (
    <div className="cal-acc">
      <span className={`prov ${c.provider}`}>{PROVIDER[c.provider].short}</span>
      <div className="grow">
        <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.account || c.name}</b>
        <span className="hint">
          {PROVIDER[c.provider].label}{c.lastSync && ` · aktualisiert ${fmt(new Date(c.lastSync), 'HH:mm')}`}
        </span>
        {c.lastError && <span className="hint" style={{ color: 'var(--danger)', display: 'block' }}>⚠ {c.lastError}</span>}
      </div>
      {extra}
      <Switch on={c.enabled} onChange={(v) => upd.mutate(v)} label="Anzeigen" />
      <button className="btn ghost icon" style={{ width: 40, height: 40 }} aria-label="Entfernen" onClick={() => confirm(`„${c.account || c.name}“ entfernen?`) && del.mutate()}><Trash2 size={17} /></button>
    </div>
  );
}

/** Kalender-Konten einer Person (max. 5): Liste + "Konto verknüpfen" */
export function CalendarAccounts({ memberId, startOpen = false }: { memberId: string | null; startOpen?: boolean }) {
  const qc = useQueryClient();
  const cals = useCalendars();
  const mine = (cals.data ?? []).filter((c) => c.memberId === memberId && c.provider !== 'demo');
  const [open, setOpen] = useState(startOpen);
  const [provider, setProvider] = useState<CalendarProvider>('google');
  const [account, setAccount] = useState('');
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const test = useMutation({
    mutationFn: () => api.testCalendar(url),
    onSuccess: (r) => setMsg(r.ok ? { ok: true, text: `Verbindung ok · ${r.events} Termine gefunden` } : { ok: false, text: r.error ?? 'Fehler' }),
    onError: (e) => setMsg({ ok: false, text: errMsg(e) }),
  });
  const add = useMutation({
    mutationFn: () => api.addCalendar({ provider, url, account: account.trim(), memberId }),
    onSuccess: () => {
      setAccount(''); setUrl(''); setMsg(null); setOpen(false);
      void qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] }));
    },
    onError: (e) => setMsg({ ok: false, text: errMsg(e) }),
  });
  const full = mine.length >= MAX_CALENDARS_PER_MEMBER;

  return (
    <div>
      {mine.map((c) => <CalendarRow key={c.id} c={c} />)}
      {mine.length === 0 && !open && <p className="hint" style={{ margin: '4px 0 8px' }}>Noch kein Kalender verknüpft – Termine können trotzdem im Dashboard eingetragen werden.</p>}
      {!open && !full && (
        <button className="btn ghost sm" onClick={() => setOpen(true)}><Plus size={16} /> Kalender-Konto verknüpfen ({mine.length}/{MAX_CALENDARS_PER_MEMBER})</button>
      )}
      {full && <p className="hint">Maximal {MAX_CALENDARS_PER_MEMBER} Konten pro Person erreicht.</p>}
      {open && (
        <div className="note" style={{ background: 'var(--soft)' }}>
          <div className="seg" style={{ marginBottom: 10 }}>
            {(['google', 'outlook', 'ics'] as CalendarProvider[]).map((p) => (
              <button key={p} type="button" className={provider === p ? 'on' : ''} onClick={() => { setProvider(p); setMsg(null); }}>{PROVIDER[p].label}</button>
            ))}
          </div>
          <p className="hint" style={{ marginTop: 0 }}>{HELP[provider]}</p>
          <div className="field"><label>E-Mail-Adresse / Name</label>
            <input value={account} onChange={(e) => setAccount(e.target.value)} placeholder={provider === 'outlook' ? 'name@hotmail.com' : 'name@gmail.com'} autoCapitalize="none" autoCorrect="off" inputMode="email" maxLength={80} /></div>
          <div className="field"><label>Geheimer iCal-Link</label>
            <input value={url} onChange={(e) => { setUrl(e.target.value); setMsg(null); }} placeholder="https://… oder webcal://…" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></div>
          {msg && <div className={`note ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</div>}
          <div className="row">
            <button className="btn ghost sm" disabled={!url || test.isPending} onClick={() => test.mutate()}><RefreshCw size={15} className={test.isPending ? 'spin' : ''} /> Testen</button>
            <button className="btn sm" disabled={!url || add.isPending} onClick={() => add.mutate()}>Verknüpfen</button>
            <button className="btn ghost sm" onClick={() => { setOpen(false); setMsg(null); }}>Abbrechen</button>
          </div>
        </div>
      )}
    </div>
  );
}
