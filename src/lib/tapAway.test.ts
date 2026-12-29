// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { tapClosedMenu } from './tapAway';

it('nur das Tippen bei offenem Menü zählt, das nächste wieder nicht – auch wenn das Menü beim Drücken verschwindet', () => {
  const tap = () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  tap();
  expect(tapClosedMenu()).toBe(false);
  const menu = document.body.appendChild(document.createElement('div'));
  menu.className = 'popover';
  document.addEventListener('pointerdown', () => menu.remove(), { capture: true, once: true });
  tap();
  expect(menu.isConnected).toBe(false);
  expect(tapClosedMenu()).toBe(true);
  tap();
  expect(tapClosedMenu()).toBe(false);
});
