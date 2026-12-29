// Hinweis oben, wenn eine Erinnerung aus Google fällig ist („Zahnarzt · in 30 Min.“) – bis der Termin beginnt.
// Antippen öffnet den Termin, „×“ blendet ihn auf diesem Gerät aus. Termine aus dem Vorrat (src/hooks/queries.ts).
import { useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useApp } from '../ctx';
import { useEventsReserve, useNow } from '../hooks';
import { eventColor } from '../lib/date';
import { dueHints, hideHint, hintKey, loadHidden, whenText } from '../lib/reminderHints';
import { cssVars } from './ui';

const store = () => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

export function ReminderBar() {
  const { members, openEvent } = useApp();
  const events = useEventsReserve();
  const now = useNow(30_000);
  const [, redraw] = useState(0);
  const hints = dueHints(events.data ?? [], now, loadHidden(store(), now.getTime()));
  if (!hints.length) return null;
  return (
    <div className="reminder-bars" role="status">
      {hints.map((e) => (
        <div key={hintKey(e)} className="reminder-bar u-stripe-l" style={cssVars({ '--c': eventColor(members, e) })}>
          <button className="reminder-open press" onClick={() => openEvent(e)}>
            <Bell size={20} aria-hidden />
            <span>
              <b>{e.title}</b> · {whenText(e, now)}
              {e.location && <span className="reminder-place"> · {e.location}</span>}
            </span>
          </button>
          <button
            className="btn ghost icon reminder-close"
            aria-label={`Erinnerung „${e.title}“ ausblenden`}
            onClick={() => {
              hideHint(store(), e, Date.now());
              redraw((n) => n + 1);
            }}
          >
            <X size={20} />
          </button>
        </div>
      ))}
    </div>
  );
}
