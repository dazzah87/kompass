import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw } from 'lucide-react';
import { PROVIDER_HELP, PROVIDER_INFO, feedUrlProblem, providerFromEmail, providerFromUrl } from '../../../shared/providers';
import { MAX_CALENDARS_PER_MEMBER, type CalendarProvider } from '../../../shared/types';
import { api } from '../../api';
import { useCalendars } from '../../hooks';
import { CalendarRow } from './CalendarRow';
import { errMsg } from './common';

type Real = Exclude<CalendarProvider, 'demo'>;
const CHOICES: Real[] = ['google', 'outlook', 'icloud', 'ics'];

/** Kalender-Konten einer Person (max. 5). Anbieter wird aus E-Mail bzw. Link erkannt. */
export function CalendarAccounts({ memberId, startOpen = false }: { memberId: string | null; startOpen?: boolean }) {
  const qc = useQueryClient();
  const cals = useCalendars();
  const mine = (cals.data ?? []).filter((c) => c.memberId === memberId && c.provider !== 'demo');
  const [open, setOpen] = useState(startOpen);
  const [provider, setProvider] = useState<Real>('google');
  const [account, setAccount] = useState('');
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const problem = feedUrlProblem(url);

  const onEmail = (v: string) => { setAccount(v); if (v.includes('@')) setProvider(providerFromEmail(v)); };
  const onUrl = (v: string) => { setUrl(v); setMsg(null); const p = providerFromUrl(v); if (p) setProvider(p); };
  const reset = () => { setAccount(''); setUrl(''); setMsg(null); setOpen(false); };

  const test = useMutation({
    mutationFn: () => api.testCalendar(url),
    onSuccess: (r) => setMsg(r.ok ? { ok: true, text: `Verbindung ok · ${r.events} Termine gefunden` } : { ok: false, text: r.error ?? 'Fehler' }),
    onError: (e) => setMsg({ ok: false, text: errMsg(e) }),
  });
  const add = useMutation({
    mutationFn: () => api.addCalendar({ provider, url, account: account.trim(), memberId }),
    onSuccess: () => { reset(); void qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] })); },
    onError: (e) => setMsg({ ok: false, text: errMsg(e) }),
  });
  const full = mine.length >= MAX_CALENDARS_PER_MEMBER;

  return (
    <div>
      {mine.map((c) => <CalendarRow key={c.id} c={c} />)}
      {mine.length === 0 && !open && <p className="hint">Noch kein Kalender verknüpft – Termine können trotzdem im Dashboard eingetragen werden.</p>}
      {!open && !full && <button className="btn ghost sm" onClick={() => setOpen(true)}><Plus size={16} /> Kalender-Konto verknüpfen ({mine.length}/{MAX_CALENDARS_PER_MEMBER})</button>}
      {full && <p className="hint">Maximal {MAX_CALENDARS_PER_MEMBER} Konten pro Person erreicht.</p>}
      {open && (
        <div className="note form-box">
          <div className="field"><label>1. E-Mail-Adresse des Kontos</label>
            <input value={account} onChange={(e) => onEmail(e.target.value)} placeholder="name@gmail.com, name@outlook.de, name@icloud.com …"
              autoCapitalize="none" autoCorrect="off" inputMode="email" maxLength={80} />
          </div>
          <div className="seg" style={{ marginBottom: 8 }}>
            {CHOICES.map((p) => <button key={p} type="button" className={provider === p ? 'on' : ''} onClick={() => setProvider(p)}>{PROVIDER_INFO[p].label}</button>)}
          </div>
          <p className="hint">2. {PROVIDER_HELP[provider]}</p>
          <div className="field"><label>3. Kalender-Link einfügen</label>
            <input value={url} onChange={(e) => onUrl(e.target.value)} placeholder="https://… oder webcal://…" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </div>
          {problem && <div className="note err">{problem}</div>}
          {msg && <div className={`note ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</div>}
          <div className="row">
            <button className="btn ghost sm" disabled={!url || !!problem || test.isPending} onClick={() => test.mutate()}><RefreshCw size={15} className={test.isPending ? 'spin' : ''} /> Testen</button>
            <button className="btn sm" disabled={!url || !!problem || add.isPending} onClick={() => add.mutate()}>Verknüpfen</button>
            <button className="btn ghost sm" onClick={reset}>Abbrechen</button>
          </div>
        </div>
      )}
    </div>
  );
}
