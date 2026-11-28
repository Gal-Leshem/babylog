/**
 * Where a server request spent its time: milliseconds per kind of work, and "<kind>#" = number of calls (sent back with
 * `debug: true`, shown in the phone's sync log). (Log 5, 28 Nov 2026) a timed call made inside another one counts only for
 * itself: the outer kind gets its own time without the inner one, so the kinds add up to at most the request's time (finding
 * the Events tab inside counting its rows was counted twice, and "לשונית ושורות" read more than the whole request).
 */
export function makeTimer(now: () => number = () => Date.now()) {
  let spent: Record<string, number> = {};
  const inner: number[] = []; // time taken by timed calls inside each open one
  return {
    timed<T>(kind: string, fn: () => T): T {
      const t0 = now();
      inner.push(0);
      try {
        return fn();
      } finally {
        const dt = now() - t0;
        const nested = inner.pop() ?? 0;
        spent[kind] = (spent[kind] ?? 0) + (dt - nested);
        spent[`${kind}#`] = (spent[`${kind}#`] ?? 0) + 1;
        if (inner.length) inner[inner.length - 1]! += dt;
      }
    },
    spent: () => spent,
    reset: () => {
      spent = {};
      inner.length = 0;
    },
  };
}
