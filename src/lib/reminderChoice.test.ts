import { describe, expect, it } from 'vitest';
import { reminderFromValue, reminderOptions, reminderSummary, reminderValue } from './reminderChoice';

describe('Auswahl „Erinnerung“', () => {
  it('mit Uhrzeit: wie eingestellt, keine, Vorläufe bis 1 Tag', () => {
    expect(reminderOptions(false).map((o) => o.label)).toEqual([
      'Wie eingestellt',
      'Keine',
      'Zu Beginn',
      '5 Min. vorher',
      '15 Min. vorher',
      '30 Min. vorher',
      '1 Std. vorher',
      '2 Std. vorher',
      '1 Tag vorher',
    ]);
  });

  it('ganztags: keine (= wie bisher), Vorabend, Vortag, zwei Tage vorher', () => {
    expect(reminderOptions(true).map((o) => o.label)).toEqual([
      'Keine',
      'Am Vortag um 18:00',
      'Am Vortag um 09:00',
      '2 Tage vorher um 18:00',
    ]);
  });

  it('Wert ⇄ gespeichert, hin und zurück', () => {
    for (const r of [null, [], [15], [1440]]) expect(reminderFromValue(reminderValue(r, false))).toEqual(r);
    expect(reminderFromValue(reminderValue([360], true))).toEqual([360]);
    expect(reminderValue([], true)).toBe(''); // ganztags „Keine“ = wie eingestellt
    expect(reminderValue([360], false)).toBe(''); // passt nicht zur Art
  });

  it('Kurzfassung nur bei bewusster Wahl', () => {
    expect(reminderSummary({ reminders: null, allDay: false })).toBe('');
    expect(reminderSummary({ reminders: [], allDay: false })).toBe('Keine Erinnerung');
    expect(reminderSummary({ reminders: [], allDay: true })).toBe('');
    expect(reminderSummary({ reminders: [900], allDay: true })).toBe('Erinnerung am Vortag um 09:00');
  });
});
