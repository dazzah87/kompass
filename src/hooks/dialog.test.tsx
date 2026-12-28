// @vitest-environment happy-dom
// Fenster als natives <dialog>: öffnet modal, Escape fragt React, Fokus kehrt zum Knopf zurück, oberstes Fenster ist bekannt.
import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBackdropClose, useDialog, useTopLayerHost } from './dialog';

function Win({ onClose, label }: { onClose: () => void; label: string }) {
  const ref = useDialog(onClose);
  return (
    <dialog ref={ref} aria-label={label}>
      <button>Schließen</button>
      <input data-autofocus aria-label="Titel" />
    </dialog>
  );
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

function Form({ onClose }: { onClose: () => void }) {
  const ref = useDialog(onClose);
  return (
    <dialog ref={ref} onClick={useBackdropClose(ref, onClose)}>
      <input aria-label="Suche" />
      <form>
        <input aria-label="Titel" />
      </form>
    </dialog>
  );
}
describe('useBackdropClose', () => {
  it('daneben tippen schließt, im Fenster nicht – und nicht mehr, sobald im Formular etwas eingegeben ist', () => {
    const onClose = vi.fn();
    const view = render(<Form onClose={onClose} />);
    const d = document.querySelector('dialog')!;
    fireEvent.click(view.getByLabelText('Titel'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.input(view.getByLabelText('Suche'), { target: { value: 'x' } }); // kein Formular: nichts zu verlieren
    fireEvent.click(d);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.input(view.getByLabelText('Titel'), { target: { value: 'Zahnarzt' } });
    fireEvent.click(d);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('useDialog', () => {
  it('öffnet modal und setzt den Fokus auf das markierte Feld', () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    render(<Win onClose={() => {}} label="Fenster" />);
    const d = document.querySelector('dialog')!;
    expect(showModal).toHaveBeenCalledTimes(1); // modal, nicht nur sichtbar: der Rest der Seite ist gesperrt
    expect(d.open).toBe(true);
    expect(document.activeElement).toBe(d.querySelector('input'));
  });
  it('Escape schließt nicht selbst, sondern fragt React; schließt der Browser doch, zieht React nach', () => {
    const onClose = vi.fn();
    render(<Win onClose={onClose} label="Fenster" />);
    const d = document.querySelector('dialog')!;
    const cancel = new Event('cancel', { cancelable: true });
    d.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    d.dispatchEvent(new Event('close'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
  it('nach dem Schließen ist das Fenster zu und der Fokus zurück am öffnenden Knopf', () => {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    const view = render(<Win onClose={() => {}} label="Fenster" />);
    const d = document.querySelector('dialog')!;
    view.unmount();
    expect(d.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
  it('ein inzwischen gesperrter (inert) Knopf bekommt den Fokus nicht zurück', () => {
    const box = document.body.appendChild(document.createElement('div'));
    const opener = box.appendChild(document.createElement('button'));
    opener.focus();
    const view = render(<Win onClose={() => {}} label="Fenster" />);
    box.setAttribute('inert', '');
    const focus = vi.spyOn(opener, 'focus');
    view.unmount();
    expect(focus).not.toHaveBeenCalled();
  });
});

describe('useTopLayerHost', () => {
  it('ohne Fenster <body>, sonst das zuletzt geöffnete; schließt es, das darunter', () => {
    const host = renderHook(() => useTopLayerHost());
    expect(host.result.current).toBe(document.body);
    let first!: ReturnType<typeof render>;
    let second!: ReturnType<typeof render>;
    act(() => {
      first = render(<Win onClose={() => {}} label="Erstes" />);
    });
    act(() => {
      second = render(<Win onClose={() => {}} label="Zweites" />);
    });
    expect(host.result.current.getAttribute('aria-label')).toBe('Zweites');
    act(() => second.unmount());
    expect(host.result.current.getAttribute('aria-label')).toBe('Erstes');
    act(() => first.unmount());
    expect(host.result.current).toBe(document.body);
  });
});
