import { describe, expect, it, vi } from 'vitest';
import { onNewContact, requestNewContact, takeNewContact } from './newContact';

vi.stubGlobal('window', new EventTarget()); // Node kennt EventTarget/Event, aber kein window

describe('„Neu“ → „Lokales“', () => {
  it('Wunsch vor dem Nachladen der Ansicht geht nicht verloren, und nur einmal', () => {
    requestNewContact();
    const open = vi.fn();
    const off = onNewContact(open);
    expect(open).toHaveBeenCalledTimes(1);
    requestNewContact();
    expect(open).toHaveBeenCalledTimes(2);
    off();
    requestNewContact();
    expect(open).toHaveBeenCalledTimes(2);
    expect(takeNewContact()).toBe(true);
    expect(takeNewContact()).toBe(false);
  });
  it('ohne Wunsch öffnet sich nichts', () => {
    const open = vi.fn();
    onNewContact(open)();
    expect(open).not.toHaveBeenCalled();
  });
});
