// Reiter „Kalender“, oben: Online-Kalender verbinden – je Person und fuer die ganze Familie (frueher unter „Familie“).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useCalendars } from '../../hooks';
import { Face, cssVars } from '../ui';
import { CalendarAccounts } from './CalendarAccounts';
import { CalendarRow } from './CalendarRow';
import { Card } from './common';

export function CalendarSources() {
  const { members } = useApp();
  const qc = useQueryClient();
  const refresh = useMutation({ mutationFn: api.refreshCalendars, onSuccess: () => qc.invalidateQueries({ queryKey: ['calendars'] }) });
  const cals = useCalendars();
  return (
    <>
      <Card
        title="Kalender verbinden"
        hint="Je Person: Gmail, Outlook/Hotmail, iCloud oder ein Kalender-Link. Die Termine erscheinen in der Farbe der Person. Personen legst du unter „Familie“ an."
      >
        {members.map((m) => (
          <section key={m.id} className="cal-person" style={cssVars({ '--c': m.color })} aria-label={`Kalender von ${m.name}`}>
            <h3>
              <span className="avatar" style={cssVars({ '--s': '32px', '--c': m.color })}>
                <Face member={m} />
              </span>
              {m.name}
            </h3>
            <CalendarAccounts memberId={m.id} />
          </section>
        ))}
      </Card>
      <Card
        title="Kalender für die ganze Familie"
        hint="Zum Beispiel Schul- oder Vereinskalender. Alle sehen sie – in der Farbe für „Alle“ (Reiter Familie) oder, wenn du Personen wählst, in der Farbe der ersten."
      >
        {/* Beispieldaten: hier ein-/ausschalten oder entfernen */}
        {(cals.data ?? [])
          .filter((c) => c.provider === 'demo')
          .map((c) => (
            <CalendarRow key={c.id} c={c} />
          ))}
        <CalendarAccounts memberId={null} />
        <div className="row u-mt-4">
          <button className="btn ghost sm" onClick={() => refresh.mutate()}>
            Jetzt neu abgleichen
          </button>
          <span className="hint">„Beispieldaten“ oben ausschalten, sobald echte Kalender verbunden sind.</span>
        </div>
      </Card>
    </>
  );
}
