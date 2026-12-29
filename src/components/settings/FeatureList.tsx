import type { ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { moveNav, type NavFeature } from '../../../shared/navOrder';
import type { Settings } from '../../../shared/settings';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { GlideList } from '../GlideList';
import { Switch } from '../ui';
import { Card, SetRow } from './common';
import { AREA_NAME } from '../../lib/areas';

/** Zusatz, wenn Kompass den Bereich ausgeblendet hat (vier Wochen ungenutzt, shared/featureUse.ts) */
const withHidden = (hint: string, day: string | undefined) =>
  day ? `${hint} · Ausgeblendet am ${Number(day.slice(8))}.${Number(day.slice(5, 7))}., weil ihn vier Wochen niemand benutzt hat` : hint;

const TITLE: Record<NavFeature, string> = AREA_NAME;

function hint(k: NavFeature, s: Settings): string {
  const f = s.features;
  switch (k) {
    case 'chores':
      return f.chores
        ? 'Die Tafel mit einer Spalte je Person, dazu „Mein Tag“ für die Kinder'
        : 'Aus – Aufgaben bleiben gespeichert, ohne Erinnerung; „Mein Tag“ ist mit aus';
    case 'lists':
      return f.lists ? 'To-Dos und Einkaufsliste' : 'Aus – Einträge bleiben gespeichert, ohne Erinnerung';
    case 'school':
      return withHidden('Stundenpläne der Kinder', s.autoHidden.school);
    case 'contacts':
      return withHidden(
        'Notfall, Ärzte, Schule, Ämter … – mit Sprechzeiten und Adresse; Eltern pflegen sie direkt dort',
        s.autoHidden.contacts,
      );
    case 'vacation':
      return withHidden('Jahr auf einen Blick: Urlaube, Schulferien, Feiertage, Brückentage – zum Planen', s.autoHidden.vacation);
    case 'home':
      return 'Radio auf diesem Gerät hören, per AirPlay auch auf Boxen';
  }
}

/** Karte „Funktionen“: Kalender fest oben, darunter jeder Bereich mit Schalter und Pfeilen –
 *  die Reihenfolge hier ist die Reihenfolge in der Leiste (für die ganze Familie, shared/navOrder.ts). */
export function FeatureList() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  const order = s.navOrder;

  const row = (k: NavFeature, i: number): ReactNode => (
    <div key={k} className="feature-row" data-glide={k}>
      <SetRow title={TITLE[k]} hint={hint(k, s)}>
        <div className="feature-move">
          <button
            type="button"
            className="btn ghost icon sm-icon"
            aria-label={`${TITLE[k]} nach oben`}
            disabled={i === 0}
            onClick={() => save.mutate((now) => ({ navOrder: moveNav(now.navOrder, k, -1) }))}
          >
            <ChevronUp size={20} />
          </button>
          <button
            type="button"
            className="btn ghost icon sm-icon"
            aria-label={`${TITLE[k]} nach unten`}
            disabled={i === order.length - 1}
            onClick={() => save.mutate((now) => ({ navOrder: moveNav(now.navOrder, k, 1) }))}
          >
            <ChevronDown size={20} />
          </button>
        </div>
        <Switch on={s.features[k]} onChange={(v) => save.mutate({ features: { [k]: v } })} label={TITLE[k]} />
      </SetRow>
      {k === 'lists' && s.features.lists && (
        <SetRow
          title="Einkaufsliste"
          hint={withHidden('Eigene Liste unter „Listen“ – was schon draufsteht, kommt nicht doppelt drauf', s.autoHidden.shopping)}
        >
          <Switch on={s.features.shopping} onChange={(v) => save.mutate({ features: { shopping: v } })} label="Einkaufsliste" />
        </SetRow>
      )}
    </div>
  );

  return (
    <Card
      title="Funktionen"
      hint="Mit den Pfeilen änderst du die Reihenfolge in der Leiste. Was du ausschaltest, bleibt gespeichert. Die meisten Bereiche schaltet Kompass selbst aus, wenn sie vier Wochen niemand benutzt."
    >
      <SetRow
        title="Kalender"
        hint="Steht in der Leiste immer ganz oben. Ausgeschaltet gibt es auch keine Termine auf der Startseite und keine Termin-Erinnerungen"
      >
        <Switch on={s.features.calendar} onChange={(v) => save.mutate({ features: { calendar: v } })} label="Kalender" />
      </SetRow>
      <GlideList ids={order}>{order.map(row)}</GlideList>
    </Card>
  );
}
