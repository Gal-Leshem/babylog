/**
 * (F34, owner 21 Dec 2026) The consent feature and the new "פרטיות ותנאים" ship OFF, so other work can ship; the owner turns
 * it on in its own thread, after the last changes, with an explicit yes (and that ship, like every ship of it, waits for it).
 * Off, the app is as it was before the feature: the old page, no boxes, no window, usage counts as before.
 * Tests turn it on for one browser with `localStorage['bl.flag.consent'] = 'on'` (`consentFlag` in `e2e/helpers.ts`).
 */
export const CONSENT_ON = false;
export const CONSENT_FLAG_KEY = 'bl.flag.consent';

export function consentOn(): boolean {
  if (CONSENT_ON) return true;
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(CONSENT_FLAG_KEY) === 'on';
  } catch {
    return false;
  }
}
