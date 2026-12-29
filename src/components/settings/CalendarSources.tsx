// Reiter „Kalender“, oben: Online-Kalender verbinden – je Person und fuer die ganze Familie (frueher unter „Familie“).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useCalendars } from '../../hooks';
import { cssVars } from '../ui';
import { CalendarAccounts } from './CalendarAccounts';
import { CalendarRow } from './CalendarRow';
import { Card } from './common';

export function CalendarSources() {
  const { members } = useApp();
  const qc = useQueryClient();
  const refresh = useMutation({ mutationFn: api.refreshCalendars, onSuccess: () => qc.invalidateQueries({ queryKey: ['calendars'] }) });
  const cals = useCalendars();
  const list = cals.data ?? [];
  // Beispieldaten noch an, obwohl echte Kalender da sind
  const demoOn = list.some((c) => c.provider === 'demo' && c.enabled) && list.some((c) => c.provider !== 'demo');
  return (
    <>
      <Card title="Kalender verbinden" hint="Gmail, Outlook, iCloud oder ein Link. Termine erscheinen in der Farbe der Person.">
        {members.map((m) => (
          <section key={m.id} className="cal-person" style={cssVars({ '--c': m.color })} aria-label={`Kalender von ${m.name}`}>
            <CalendarAccounts memberId={m.id} person={m} />
          </section>
        ))}
      </Card>
      <Card
        title="Kalender für die ganze Familie"
        hint="Zum Beispiel vom Verein oder von der Schule."
        info="Die Termine haben die Farbe für „Alle“ (Reiter „Familie“). Wählt ihr unter dem Kalender Personen aus, gilt die Farbe der ersten."
      >
        {/* Beispieldaten: hier ein-/ausschalten oder entfernen */}
        {list
          .filter((c) => c.provider === 'demo')
          .map((c) => (
            <CalendarRow key={c.id} c={c} />
          ))}
        <CalendarAccounts memberId={null} />
        <div className="row u-mt-4">
          <button className="btn ghost sm" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
            <RefreshCw size={16} className={refresh.isPending ? 'spin' : ''} /> Alle Kalender abgleichen
          </button>
          {demoOn && <span className="hint">Eure Kalender sind verbunden, die Beispieldaten können aus.</span>}
        </div>
      </Card>
    </>
  );
}
