import { describe, expect, it } from 'vitest';
import { CONSENT_ON } from '../src/app/flags';

// (F34, owner 21 Dec 2026) the consent feature ships OFF until the owner says, in its own thread, to turn it on. Changing
// this test is part of turning it on, so the flag cannot flip by accident with another change.
describe('feature flags', () => {
  it('consent is off as shipped', () => {
    expect(CONSENT_ON).toBe(false);
  });
});
