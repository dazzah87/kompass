// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, expect, it } from 'vitest';
import { useNeedle } from './needle';

afterEach(cleanup);

function Rail({ index }: { index: number }) {
  const nav = useRef<HTMLElement>(null);
  useNeedle(nav, index, 5);
  return <nav ref={nav} />;
}
const turn = () => document.querySelector('nav')!.style.getPropertyValue('--needle-turn');

it('steht beim Laden richtig, dreht auf dem kürzeren Weg weiter und bleibt in den Einstellungen stehen', () => {
  const { rerender } = render(<Rail index={4} />);
  expect(turn()).toBe('-72deg');
  rerender(<Rail index={1} />);
  expect(turn()).toBe('72deg');
  rerender(<Rail index={-1} />);
  expect(turn()).toBe('72deg');
});
