// Reiter „Familie“: Farbe für „Alle“ – Termine und Aufgaben ohne bestimmte Person, Spalte „Alle“, Knopf „Alle“ oben.
import { nextFreePastel, pastelName } from '../../../shared/palette';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { ColorPicker } from './ColorPicker';
import { Card, Seg, SetRow } from './common';

export function FamilyColor() {
  const { settings: s, members } = useApp();
  const save = useSaveSettings();
  const own = s.familyColor !== '';
  const pick = (familyColor: string) => save.mutate({ familyColor });
  return (
    <Card title="Farbe für „Alle“" hint="Für Termine und Aufgaben der ganzen Familie (ohne bestimmte Person).">
      <SetRow title="Farbe" hint={own ? pastelName(s.familyColor) : 'Wie bisher'} family>
        <Seg
          value={own ? 'own' : 'grey'}
          options={[
            ['grey', 'Grau'],
            ['own', 'Eigene'],
          ]}
          onChange={(v) => pick(v === 'grey' ? '' : nextFreePastel(members.map((m) => m.color)))}
        />
      </SetRow>
      {own && <ColorPicker value={s.familyColor} onChange={pick} members={members} />}
    </Card>
  );
}
