// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import { SetupScreen } from './Auth';

vi.mock('../api', () => ({ api: { setup: vi.fn() }, ApiError: class extends Error {} }));
const setup = vi.mocked(api.setup);

afterEach(() => {
  cleanup();
  setup.mockReset();
});

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SetupScreen />
    </QueryClientProvider>,
  );
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('Ersteinrichtung: Profil', () => {
  it('Schulkind ist vorgewählt; gewähltes Profil geht mit, die Wiederholung des Passworts nicht', async () => {
    setup.mockResolvedValue({} as Awaited<ReturnType<typeof api.setup>>);
    show();
    expect(screen.getByRole('radio', { name: 'Schulkind' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Nur Kalender' }));
    expect(screen.getByRole('radio', { name: 'Nur Kalender' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('setup-profile-hint').textContent).toMatch(/^Nur der Familienkalender/);
    type('Einrichtungscode', 'ABC');
    type('Passwort (min. 10 Zeichen)', 'geheim-1234');
    type('Passwort wiederholen', 'geheim-1234');
    fireEvent.click(screen.getByRole('button', { name: 'Konto anlegen' }));
    await waitFor(() => expect(setup).toHaveBeenCalled());
    expect(setup.mock.calls[0]![0]).toEqual({
      setupCode: 'ABC',
      username: 'admin',
      displayName: '',
      password: 'geheim-1234',
      profile: 'calendar',
    });
  });
});
