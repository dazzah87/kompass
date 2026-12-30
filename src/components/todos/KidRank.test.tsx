// @vitest-environment happy-dom
// Neue Stufe am Ende von „Alles geschafft“: erst zeigen und ansagen, wenn der Kompass fertig ist (hold).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const speak = vi.hoisted(() => vi.fn());
vi.mock('../../addons/tts/speak', () => ({ canSpeak: () => true, speak }));
vi.mock('../../hooks', () => ({ useRankSeen: () => ({ mutate: vi.fn() }) }));
vi.mock('./RankMap', () => ({ RankMap: () => null }));
import { RANKS } from '../../../shared/ranks';
import { KidRank } from './KidRank';

afterEach(() => {
  cleanup();
  speak.mockClear();
});
const at = (total: number, hold: boolean) => <KidRank memberId="k" color="#aabbcc" total={total} seen={0} week={0} hold={hold} />;
const party = () => screen.queryByRole('button', { name: /^Neue Stufe!/ });
const next = RANKS[1]!.from;

it('während der Kompass läuft: keine Ansage, kein „Befördert!“; danach beides genau einmal', () => {
  const { rerender } = render(at(next - 1, true));
  rerender(at(next, true));
  expect(party()).toBeNull();
  expect(speak).not.toHaveBeenCalled();
  rerender(at(next, false));
  expect(party()).not.toBeNull();
  rerender(at(next, false));
  expect(speak).toHaveBeenCalledTimes(1);
});

it('ohne Kompass (Stern von einem anderen Gerät): sofort', () => {
  const { rerender } = render(at(next - 1, false));
  rerender(at(next, false));
  expect(party()).not.toBeNull();
  expect(speak).toHaveBeenCalledTimes(1);
});
