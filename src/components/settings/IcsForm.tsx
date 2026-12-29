import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Info, RefreshCw } from 'lucide-react';
import { PROVIDER_HELP, PROVIDER_INFO, feedUrlProblem, providerFromEmail, providerFromUrl } from '../../../shared/providers';
import type { CalendarProvider } from '../../../shared/types';
import { api } from '../../api';
import { linkify } from '../../lib/linkify';
import { errMsg } from '../../lib/mutationErrors';
import { Field } from '../ui';
import { SlideMark } from '../SlideMark';

export type Real = Exclude<CalendarProvider, 'demo'>;
const CHOICES: Real[] = ['google', 'outlook', 'icloud', 'ics'];

/** Kalender nur lesen per geheimem iCal-Link (ohne Anmeldung beim Anbieter). */
export function IcsForm({ memberId, initial = 'ics', onDone }: { memberId: string | null; initial?: Real; onDone: () => void }) {
  const qc = useQueryClient();
  const [provider, setProvider] = useState<Real>(initial);
  const [account, setAccount] = useState('');
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const problem = feedUrlProblem(url);

  const onEmail = (v: string) => {
    setAccount(v);
    if (v.includes('@')) setProvider(providerFromEmail(v));
  };
  const onUrl = (v: string) => {
    setUrl(v);
    setMsg(null);
    const p = providerFromUrl(v);
    if (p) setProvider(p);
  };
  const test = useMutation({
    meta: { errorShown: true },
    mutationFn: () => api.testCalendar(url),
    onSuccess: (r) =>
      setMsg(
        r.ok
          ? { ok: true, text: `Verbindung ok · ${r.events} Termine gefunden` }
          : { ok: false, text: r.error ?? 'Kalender-Link funktioniert nicht. Bitte den ganzen Link aus Google/Outlook/iCloud kopieren.' },
      ),
    onError: (e) => setMsg({ ok: false, text: errMsg(e) }),
  });
  const add = useMutation({
    meta: { errorShown: true },
    mutationFn: () => api.addCalendar({ provider, url, account: account.trim(), memberId }),
    onSuccess: () => {
      onDone();
      void qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] }));
    },
    onError: (e) => setMsg({ ok: false, text: errMsg(e) }),
  });

  return (
    <div className="note form-box set-form">
      <Field label="Name oder E-Mail (so heißt er in der Liste)">
        <input
          value={account}
          onChange={(e) => onEmail(e.target.value)}
          placeholder="z. B. nutzer1@gmail.com oder Schulferien"
          autoCapitalize="none"
          autoCorrect="off"
          maxLength={80}
        />
      </Field>
      <SlideMark className="seg u-mb-4">
        {CHOICES.map((p) => (
          <button key={p} type="button" className={provider === p ? 'on' : ''} onClick={() => setProvider(p)}>
            {PROVIDER_INFO[p].label}
          </button>
        ))}
      </SlideMark>
      <div className="how-to" role="note" aria-label="So findest du den Link">
        <Info size={20} aria-hidden="true" />
        <div>
          <b>So findest du den Link</b>
          <p>
            {linkify(PROVIDER_HELP[provider]).map((p, i) =>
              p.href ? (
                <a key={i} href={p.href} target="_blank" rel="noreferrer">
                  {p.text}
                </a>
              ) : (
                p.text
              ),
            )}
          </p>
        </div>
      </div>
      <Field label="Kalender-Link einfügen">
        <input
          value={url}
          onChange={(e) => onUrl(e.target.value)}
          placeholder="https://… oder webcal://…"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </Field>
      {problem && (
        <div className="note err" role="alert">
          {problem}
        </div>
      )}
      {msg && <div className={`note ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</div>}
      <div className="row">
        <button className="btn ghost sm" disabled={!url || !!problem || test.isPending} onClick={() => test.mutate()}>
          <RefreshCw size={16} className={test.isPending ? 'spin' : ''} /> Testen
        </button>
        <button className="btn sm" disabled={!url || !!problem || add.isPending} onClick={() => add.mutate()}>
          Verknüpfen
        </button>
        <button className="btn ghost sm" onClick={onDone}>
          Abbrechen
        </button>
      </div>
    </div>
  );
}
