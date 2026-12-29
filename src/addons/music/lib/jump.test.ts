import { describe, expect, it, vi } from 'vitest';
import { createJump } from './jump';

describe('Sprung vom Player ins Regal', () => {
  it('wartet, bis das Regal ihn abholt, und gilt nur einmal', () => {
    const j = createJump();
    const heard = vi.fn();
    const off = j.subscribe(heard);
    j.to('album', '40');
    expect(j.get()).toMatchObject({ kind: 'album', id: '40' });
    j.done();
    expect(j.get()).toBeNull();
    expect(heard).toHaveBeenCalledTimes(2);
    off();
    j.to('artist', '30');
    expect(heard).toHaveBeenCalledTimes(2);
  });
  it('derselbe Sprung noch einmal ist ein neuer', () => {
    const j = createJump();
    j.to('album', '40');
    const first = j.get()!.n;
    j.to('album', '40');
    expect(j.get()!.n).not.toBe(first);
  });
});
