import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// (owner, 22 Dec) The widget was painted in the colours at the top of styles.css while the app showed others, set again 700
// lines below. Each theme's colours are written in one block at the top, so what is read there is what the app shows.
it('each colour of a theme is defined once, at the top of the file', () => {
  const css = readFileSync('src/app/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // a rule on the page itself (`:root` or `html`, with any theme attribute) that sets variables, `:is(...)` children left out
  const rules = [...css.matchAll(/(?:^|\n)((?::root|html)(?:\[[^\]]*\]|:not\([^)]*\))*)\s*\{([^}]*--[^}]*)\}/g)];
  const selectors = rules.map((r) => r[1]);
  expect(selectors).toEqual([':root', ":root[data-theme='night']", ":root[data-theme='night'][data-tint='red']"]);
  for (const [, sel, body] of rules) {
    const names = [...body!.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
    expect(new Set(names).size, sel).toBe(names.length);
  }
});
