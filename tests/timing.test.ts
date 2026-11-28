import { describe, expect, it } from 'vitest';
import { makeTimer } from '../src/server/timing';

// Log 5 (28 Nov 2026): "לשונית ושורות" read more than the whole request, because counting the rows (timed) first found the tab
// (timed again, inside it). A timed call inside another now counts only for itself.
describe('server timing', () => {
  it('a timed call inside another counts once: the kinds add up to the time spent', () => {
    let clock = 0;
    const t = makeTimer(() => clock);
    t.timed('sheet', () => {
      t.timed('sheet', () => (clock += 500)); // finding the tab
      clock += 300; // counting its rows
    });
    t.timed('write', () => {
      clock += 100;
      t.timed('props', () => (clock += 40));
    });
    expect(t.spent()).toEqual({ sheet: 800, 'sheet#': 2, write: 100, 'write#': 1, props: 40, 'props#': 1 });
    const total = ['sheet', 'write', 'props'].reduce((a, k) => a + t.spent()[k]!, 0);
    expect(total).toBe(clock);
    t.reset();
    expect(t.spent()).toEqual({});
  });
});
