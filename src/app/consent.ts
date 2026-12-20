import { DOC_VERSION } from './privacyDoc';
import type { ApiRequest, ApiResponse } from '../shared/protocol';

/**
 * (consent, owner 17-20 Dec 2026) This phone's agreement to "פרטיות ותנאים": by whom (the connected person on this server),
 * which version, and the usage counts box. Kept on the phone so the app knows whether to ask again; recorded on the server
 * (the sheet's "הסכמות" tab) by `consent`, sent until the server took it. A babysitter never agrees (a notice only) and so
 * never sends usage counts.
 */
export const CONSENT_KEY = 'bl.consent.v1';

export interface ConsentSaved {
  url: string;
  me: string;
  version: number;
  usage: boolean;
  id: string;
  sent: boolean;
}

export interface ConsentKV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const kv = (): ConsentKV | null => (typeof localStorage === 'undefined' ? null : localStorage);
/** What a phone that keeps nothing (storage blocked) agreed to, for as long as the app stays open (as its config does). */
const held = new WeakMap<ConsentKV, string>();

export function loadConsent(store = kv()): ConsentSaved | null {
  try {
    let raw: string | null = null;
    try {
      raw = store?.getItem(CONSENT_KEY) ?? null;
    } catch {
      /* unreadable: what this opening kept, below */
    }
    const s = JSON.parse(raw ?? (store && held.get(store)) ?? 'null') as Partial<ConsentSaved> | null;
    if (!s || typeof s.url !== 'string' || typeof s.me !== 'string' || typeof s.version !== 'number' || typeof s.usage !== 'boolean' || typeof s.id !== 'string') return null;
    return { url: s.url, me: s.me, version: s.version, usage: s.usage, id: s.id, sent: s.sent === true };
  } catch {
    return null;
  }
}

function save(c: ConsentSaved, store = kv()): void {
  if (!store) return;
  held.set(store, JSON.stringify(c));
  try {
    store.setItem(CONSENT_KEY, JSON.stringify(c));
  } catch {
    /* storage blocked: kept for this opening only, asked again at the next (the install screen warns about such a phone) */
  }
}

type Who = { url: string; me: string } | null | undefined;
/**
 * This phone's agreement, if it was given on the server connected now. Matched by the server only: a renamed parent or
 * caregiver (the engine follows the new name) has agreed already, and every way of connecting another person (the install
 * screen, a caregiver's code) records a new agreement over this one.
 */
export function consentOf(who: Who, store = kv()): ConsentSaved | null {
  const c = loadConsent(store);
  return who && c && c.url === who.url ? c : null;
}
/** Agreed to the page as it is now (a material change raises `DOC_VERSION` and asks again). */
export const agreedNow = (who: Who, store = kv()): boolean => (consentOf(who, store)?.version ?? 0) >= DOC_VERSION;
/** Usage counts may be sent: only with an agreement whose usage box is on. */
export const usageAllowed = (who: Who, store = kv()): boolean => consentOf(who, store)?.usage === true;

/** A new record's id. */
export const newConsentId = (): string => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

/** Keeps a new agreement (or a changed usage box) as not sent yet; `newId` gives the record its own id. */
export function agree(who: { url: string; me: string }, usage: boolean, newId: () => string, store = kv()): ConsentSaved {
  const c: ConsentSaved = { url: who.url, me: who.me, version: DOC_VERSION, usage, id: newId(), sent: false };
  save(c, store);
  return c;
}

/** Sends the kept agreement if the server has not taken it yet; true once it is recorded. */
export async function sendConsent(who: Who, install: string, ask: (req: ApiRequest) => Promise<ApiResponse>, store = kv()): Promise<boolean> {
  const c = consentOf(who, store);
  if (!c) return false;
  if (c.sent) return true;
  try {
    const r = await ask({ action: 'consent', id: c.id, user: who!.me, install, version: c.version, usage: c.usage });
    if (!r.ok) return false;
  } catch {
    return false; // no network: sent at the next opening
  }
  const now = loadConsent(store);
  if (now && now.id === c.id) save({ ...now, sent: true }, store);
  return true;
}
