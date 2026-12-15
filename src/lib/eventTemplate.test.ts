import { describe, expect, it } from 'vitest';
import { applyTemplate } from './eventTemplate';
import { initialForm } from './eventForm';

const form = () => ({ ...initialForm({ start: new Date(2026, 11, 17, 15, 0) }, 'm-2'), location: 'Zuhause' });
const tpl = { title: '⚽ Fußball', memberIds: ['m-3'], allDay: false, minutes: 90, location: 'Sportplatz', count: 4 };

describe('Vorschlag übernehmen', () => {
  it('Titel, Personen, Dauer und Ort – Datum und Beginn bleiben', () => {
    const f = applyTemplate(form(), tpl);
    expect([f.title, f.memberIds, f.date, f.from, f.to, f.location]).toEqual([
      '⚽ Fußball',
      ['m-3'],
      '2026-12-17',
      '15:00',
      '16:30',
      'Sportplatz',
    ]);
  });

  it('ohne Ort bleibt der eingetragene', () => {
    expect(applyTemplate(form(), { ...tpl, location: '' }).location).toBe('Zuhause');
  });

  it('ganztägig über mehrere Tage', () => {
    const f = applyTemplate(form(), { ...tpl, allDay: true, minutes: 3 * 1440 });
    expect([f.allDay, f.date, f.endDate]).toEqual([true, '2026-12-17', '2026-12-19']);
  });
});
