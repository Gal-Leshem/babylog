import { describe, expect, it } from 'vitest';
import { insightWords } from '../src/app/words';

// (feedback #14, owner 7 Dec 2026) the insights call the baby by name when one is saved
describe('insightWords', () => {
  it('without a saved name: "התינוק" / "התינוקת" by the sex', () => {
    expect(insightWords('התינוק', 'boy').baby).toBe('התינוק');
    expect(insightWords('התינוק', 'girl').baby).toBe('התינוקת');
    expect(insightWords(undefined, 'girl').baby).toBe('התינוקת');
    expect(insightWords('', undefined).baby).toBe('התינוק');
    expect(insightWords('   ', 'girl').baby).toBe('התינוקת');
  });
  it('a Hebrew name as saved (trimmed); the verbs still follow the sex', () => {
    const w = insightWords(' פלונית ', 'girl');
    expect(w.baby).toBe('פלונית');
    expect(w.eats).toBe('אוכלת');
  });
  it('a name with Latin letters is isolated, so the Hebrew around it keeps its order', () => {
    expect(insightWords('Plonit', 'girl').baby).toBe('⁨Plonit⁩');
    expect(insightWords('פלונית Lee', 'girl').baby).toBe('⁨פלונית Lee⁩');
  });
});
