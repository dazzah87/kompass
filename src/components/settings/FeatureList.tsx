import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { moveNav, type NavFeature } from '../../../shared/navOrder';
import type { Settings } from '../../../shared/settings';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { GlideList } from '../GlideList';
import { CALENDAR_ENTRY, NAV_ENTRY, type NavItem } from '../nav';
import { Reveal } from '../Reveal';
import { Switch } from '../ui';
import { Card, SetRow } from './common';
import { AREA_NAME } from '../../lib/areas';

/** Zusatz, wenn Kompass den Bereich ausgeblendet hat (vier Wochen ungenutzt, shared/featureUse.ts) */
const withHidden = (hint: string, day: string | undefined) =>
  day ? `${hint} · Ausgeblendet am ${Number(day.slice(8))}.${Number(day.slice(5, 7))}., weil ihn vier Wochen niemand benutzt hat` : hint;

function hint(k: NavFeature, s: Settings): string {
  const f = s.features;
  switch (k) {
    case 'chores':
      return f.chores ? 'Eine Spalte je Person, dazu „Mein Tag“' : 'Aus, auch „Mein Tag“ und die Erinnerungen';
    case 'lists':
      return f.lists ? 'To-Dos und Einkaufsliste' : 'Aus, auch die Erinnerungen';
    case 'school':
      return withHidden('Stundenpläne der Kinder', s.autoHidden.school);
    case 'contacts':
      return withHidden('Notfall, Ärzte, Schule und Ämter', s.autoHidden.contacts);
    case 'vacation':
      return withHidden('Urlaub, Ferien und Brückentage im Jahr', s.autoHidden.vacation);
    case 'home':
      return 'Radio, auch per AirPlay auf Boxen';
  }
}

/** Bereich mit seinem Zeichen aus der Leiste */
const Row = ({ icon: Icon, glide, children }: { icon: NavItem['icon']; glide?: string; children: ReactNode }) => (
  <div className="feature-row" data-glide={glide}>
    <Icon size={24} />
    <div className="grow">{children}</div>
  </div>
);

/** Karte „Funktionen“: Kalender fest oben, darunter jeder Bereich mit Schalter. „Sortieren“ tauscht die Schalter gegen Pfeile –
 *  die Reihenfolge hier ist die Reihenfolge in der Leiste (für die ganze Familie, shared/navOrder.ts). */
export function FeatureList() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  const [sorting, setSorting] = useState(false);
  const order = s.navOrder;

  const move = (k: NavFeature, by: 1 | -1, last: boolean) => (
    <button
      type="button"
      className="btn ghost icon sm-icon"
      aria-label={`${AREA_NAME[k]} nach ${by < 0 ? 'oben' : 'unten'}`}
      disabled={last}
      onClick={() => save.mutate((now) => ({ navOrder: moveNav(now.navOrder, k, by) }))}
    >
      {by < 0 ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
    </button>
  );
  const row = (k: NavFeature, i: number): ReactNode => (
    <Row key={k} glide={k} icon={NAV_ENTRY[k].icon}>
      <SetRow title={AREA_NAME[k]} hint={hint(k, s)}>
        {sorting ? (
          <div className="feature-move">
            {move(k, -1, i === 0)}
            {move(k, 1, i === order.length - 1)}
          </div>
        ) : (
          <Switch on={s.features[k]} onChange={(v) => save.mutate({ features: { [k]: v } })} label={AREA_NAME[k]} />
        )}
      </SetRow>
      {k === 'lists' && (
        <Reveal open={s.features.lists && !sorting}>
          <SetRow title="Einkaufsliste" hint={withHidden('Eine eigene Liste unter „Listen“', s.autoHidden.shopping)}>
            <Switch on={s.features.shopping} onChange={(v) => save.mutate({ features: { shopping: v } })} label="Einkaufsliste" />
          </SetRow>
        </Reveal>
      )}
    </Row>
  );

  return (
    <Card
      title="Funktionen"
      hint={sorting ? 'So stehen die Bereiche auch in der Leiste.' : 'Was ihr ausschaltet, bleibt gespeichert.'}
      info="Schule, Vorfreude, Lokales und die Einkaufsliste schaltet Kompass selbst aus, wenn sie vier Wochen niemand benutzt. Hier könnt ihr sie wieder einschalten."
      action={
        <button type="button" className={`btn sm${sorting ? '' : ' ghost'}`} onClick={() => setSorting(!sorting)}>
          {sorting ? 'Fertig' : 'Sortieren'}
        </button>
      }
    >
      <Row icon={CALENDAR_ENTRY.icon}>
        <SetRow
          title="Kalender"
          hint={
            sorting
              ? 'Steht immer ganz oben'
              : s.features.calendar
                ? 'Termine in Leiste, Startseite und Erinnerungen'
                : 'Aus, auch auf der Startseite und bei den Erinnerungen'
          }
        >
          {!sorting && <Switch on={s.features.calendar} onChange={(v) => save.mutate({ features: { calendar: v } })} label="Kalender" />}
        </SetRow>
      </Row>
      <GlideList ids={order}>{order.map(row)}</GlideList>
    </Card>
  );
}
