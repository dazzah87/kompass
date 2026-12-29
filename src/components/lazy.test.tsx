// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const loads = vi.hoisted(() => [] as string[]);
vi.mock('./todos/ListsView', () => (loads.push('lists'), { ListsView: () => <p>Listen</p> }));
vi.mock('./todos/ChoresView', () => (loads.push('chores'), { ChoresView: () => <p>Aufgaben</p> }));
vi.mock('./todos/TodoModal', () => (loads.push('todo'), { TodoModal: () => null }));
vi.mock('./start/StartView', () => (loads.push('start'), { StartView: () => null }));
vi.mock('./event/EventModal', () => (loads.push('event'), { EventModal: () => null }));
vi.mock('./school/TimetableView', () => (loads.push('school'), { TimetableView: () => null }));
vi.mock('./vacation/VacationView', () => (loads.push('vacation'), { VacationView: () => null }));
vi.mock('./contacts/ContactsView', () => (loads.push('contacts'), { ContactsView: () => null }));

const { ChoresView, ListsView, warmUp } = await import('./lazy');
const { DEFAULT_SETTINGS } = await import('../../shared/settings-types');

/** erstes Bild ohne Warten auf nachgeladene Teile */
function firstPaint(el: React.ReactElement) {
  const box = document.createElement('div');
  const root = createRoot(box);
  act(() => root.render(el));
  const html = box.textContent;
  act(() => root.unmount());
  return html;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Laden bei Bedarf', () => {
  it('noch nicht geladen: „Lade …“; vorgeladen: sofort der Inhalt, ohne Aufblitzen', async () => {
    expect(firstPaint(<ListsView />)).toBe('Lade …');
    await ListsView.preload();
    expect(firstPaint(<ListsView />)).toBe('Listen');
  });

  it('warmUp: erst nach der Wartezeit, nur eingeschaltete Bereiche; abgebrochen lädt es nichts mehr', async () => {
    vi.useFakeTimers();
    loads.length = 0;
    const f = { ...DEFAULT_SETTINGS.features, chores: true, lists: false, school: false, vacation: false, contacts: true };
    warmUp(f)();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(loads).toEqual([]);
    warmUp(f);
    await vi.advanceTimersByTimeAsync(2000);
    expect(loads).toEqual([]);
    for (let i = 0; i < 40; i++) await vi.advanceTimersByTimeAsync(200);
    await vi.waitFor(() => expect(loads).toEqual(['start', 'event', 'chores', 'todo', 'contacts']));
    expect(firstPaint(<ChoresView />)).toBe('Aufgaben');
  });
});
