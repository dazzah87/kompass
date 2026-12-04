import { describe, expect, it } from 'vitest';
import { keepsAlive } from './api';

describe('keepsAlive', () => {
  it('nur Löschen (auch „Termin entfällt“, Online-Löschen) – nicht große Änderungen', () => {
    expect(keepsAlive('DELETE', '/todos/abc')).toBe(true);
    expect(keepsAlive('POST', '/events/abc/skip')).toBe(true);
    expect(keepsAlive('POST', '/sync/events/delete')).toBe(true);
    expect(keepsAlive('PUT', '/timetables/m-3')).toBe(false);
    expect(keepsAlive('POST', '/events')).toBe(false);
    expect(keepsAlive('PATCH', '/todos/abc')).toBe(false);
    expect(keepsAlive('GET', '/todos')).toBe(false);
  });
});
