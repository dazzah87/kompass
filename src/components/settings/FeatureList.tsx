import type { ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { moveNav, type NavFeature } from '../../../shared/navOrder';
import type { Settings } from '../../../shared/settings';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { Switch } from '../ui';
import { Card, SetRow } from './common';

/** Zusatz, wenn Kompass den Bereich ausgeblendet hat (vier Wochen ungenutzt, shared/featureUse.ts) */
const withHidden = (hint: string, day: string | undefined) =>
  day ? `${hint} · Ausgeblendet am ${Number(day.slice(8))}.${Number(day.slice(5, 7))}., weil ihn vier Wochen niemand benutzt hat` : hint;

const TITLE: Record<NavFeature, string> = {
  school: 'Stundenplan',
  chores: 'Aufgaben',
  lists: 'Listen',
  vacation: 'Urlaubsansicht',
  contacts: 'Lokales',
  home: 'Musik',
};

function hint(k: NavFeature, s: Settings): string {
  const f = s.features;
  switch (k) {
    case 'chores':
      return f.chores
        ? 'Die Tafel mit einer Spalte je Person, dazu „Mein Tag“ für die Kinder'
        : 'Aus – Aufgaben bleiben gespeichert, ohne Erinnerung; „Mein Tag“ ist mit aus';
    case 'lists':
      return f.lists
        ? 'To-Do und Einkauf – Dinge, die nicht an einer Person hängen'
        : 'Aus – Einträge bleiben gespeichert, ohne Erinnerung';
    case 'school':
      return withHidden('Schulstunden der Kinder, in der Leiste „Schule“', s.autoHidden.school);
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
    <div key={k} className="feature-row">
      <SetRow title={TITLE[k]} hint={hint(k, s)}>
        <div className="feature-move">
          <button
            type="button"
            className="btn ghost icon sm-icon"
            aria-label={`${TITLE[k]} nach oben`}
            disabled={i === 0}
            onClick={() => save.mutate({ navOrder: moveNav(order, k, -1) })}
          >
            <ChevronUp size={20} />
          </button>
          <button
            type="button"
            className="btn ghost icon sm-icon"
            aria-label={`${TITLE[k]} nach unten`}
            disabled={i === order.length - 1}
            onClick={() => save.mutate({ navOrder: moveNav(order, k, 1) })}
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
      hint="Was es in Kompass gibt, in der Reihenfolge der Leiste – mit den Pfeilen umsortieren. Ausgeschaltetes verschwindet aus der Leiste, die Daten bleiben gespeichert. Was vier Wochen niemand öffnet, schaltet Kompass von selbst aus."
    >
      <SetRow
        title="Kalender"
        hint="Steht unter der Startseite ganz oben in der Leiste. Aus: kein Kalender, keine Kachel „Heute“, keine Termin-Erinnerungen"
      >
        <Switch on={s.features.calendar} onChange={(v) => save.mutate({ features: { calendar: v } })} label="Kalender" />
      </SetRow>
      {order.map(row)}
    </Card>
  );
}
