// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../apiClient';
import { familyApi } from '../apiFamily';
import { PinDialog } from './PinDialog';

vi.mock('../apiFamily', () => ({ familyApi: { unlock: vi.fn() } }));
const unlock = vi.mocked(familyApi.unlock);

afterEach(() => {
  cleanup();
  unlock.mockReset();
});

const tap = (...digits: string[]) => {
  for (const d of digits) fireEvent.click(screen.getByRole('button', { name: d, hidden: true }));
};
const ok = () => screen.getByRole('button', { name: 'OK', hidden: true });

describe('Eltern-PIN (Tastenfeld)', () => {
  it('zeigt alle zehn Ziffern; OK erst ab vier Ziffern', () => {
    render(<PinDialog onDone={() => {}} />);
    for (const d of '0123456789') expect(screen.getByRole('button', { name: d, hidden: true })).toBeTruthy();
    tap('1', '2', '3');
    expect(ok()).toHaveProperty('disabled', true);
    tap('4');
    expect(ok()).toHaveProperty('disabled', false);
  });

  it('nimmt höchstens sechs Ziffern und schickt genau diese', async () => {
    unlock.mockResolvedValue({ left: 120_000 } as Awaited<ReturnType<typeof familyApi.unlock>>);
    const done = vi.fn();
    render(<PinDialog onDone={done} />);
    tap('1', '2', '3', '4', '5', '6', '7', '8');
    fireEvent.click(ok());
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(unlock).toHaveBeenCalledWith('123456');
    expect(done.mock.calls[0]![0]).toBeGreaterThan(Date.now());
  });

  it('falsche PIN: Meldung vom Server, Eingabe wieder leer', async () => {
    unlock.mockRejectedValue(new ApiError(403, 'PIN falsch'));
    render(<PinDialog onDone={() => {}} />);
    tap('9', '9', '9', '9');
    fireEvent.click(ok());
    expect((await screen.findByRole('alert', { hidden: true })).textContent).toBe('PIN falsch');
    expect(ok()).toHaveProperty('disabled', true);
  });

  it('Punkte wackeln nur bei falscher PIN, bis zur nächsten Ziffer – nicht bei Sperre oder Störung', async () => {
    const { baseElement } = render(<PinDialog onDone={() => {}} />);
    const dots = () => baseElement.querySelector('.pin-dots')!.classList.contains('wrong');
    const fails = async (e: Error) => {
      unlock.mockRejectedValueOnce(e);
      tap('9', '9', '9', '9');
      expect(dots()).toBe(false);
      fireEvent.click(ok());
      await screen.findByRole('alert', { hidden: true });
      return dots();
    };
    expect(await fails(new ApiError(401, 'PIN falsch'))).toBe(true);
    expect(await fails(new ApiError(429, 'Zu viele Versuche'))).toBe(false);
    expect(await fails(new Error('offline'))).toBe(false);
  });

  it('Löschen nimmt die letzte Ziffer zurück', () => {
    render(<PinDialog onDone={() => {}} />);
    tap('1', '2', '3', '4');
    fireEvent.click(screen.getByRole('button', { name: 'Löschen', hidden: true }));
    expect(ok()).toHaveProperty('disabled', true);
  });
});
