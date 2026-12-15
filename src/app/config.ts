import type { Role } from '../shared/people';
export interface Config {
  url: string;
  key: string;
  /** The display name of this device's user (one of the two parent names, or a caregiver's name). */
  me: string;
  /** (F29) a permanent caregiver's device (its own key, its name fixed by the server); missing = a parent's, as before */
  role?: Role;
  /** (F29 stage 2) a babysitter's device: when its access ends ('YYYY-MM-DD HH:mm', local) */
  ends?: string;
  /** (review) the start of the babysitter's link this phone joined with: the same link opened again just opens the app */
  link?: string;
}

export type NightMode = 'auto' | 'always' | 'never';

/** Colour of the night theme: the original amber, or a dim red for a dark room. */
export type NightTint = 'amber' | 'red';

/** Which part of the summary tab is shown (remembered per device). */
/** (owner, F17) 'visit': the third part, "ביקור רופא" (was "לביקור", feedback #15) */
export type SummaryView = 'day' | 'insights' | 'visit';

/** History: one day at a time, or the last 24 hours across midnight (owner; remembered per device). */
export type HistoryView = 'day' | 'last24';

export interface Prefs {
  nightMode: NightMode;
  nightTint: NightTint;
  summaryView: SummaryView;
  historyView: HistoryView;
  /**
   * (owner, F16) The insight questions this parent turned on or off by hand. A question not listed is automatic: shown once it
   * has enough data. Kept on this phone only (each parent chooses for themselves).
   */
  questions: Record<string, 'on' | 'off'>;
  /** (owner, F18) the bottle kind picked last in the bottle window on this phone (chosen again next time) */
  bottleKind?: 'expressed' | 'formula';
  /** (F18) the amount per bottle kind for which this parent said "לא עכשיו" to updating the default */
  declined?: Partial<Record<'expressed' | 'formula', number>>;
  /** (owner, F21) the icon for tummy time on this phone (one of TUMMY_ICONS); missing = the seal */
  tummyIcon?: string;
  /** (owner, F30) the drawing for pumping on this phone (one of PUMP_ICONS); missing = a */
  pumpIcon?: string;
  /** (owner, F24 stage 2) the timeline's layers this parent has on; missing = sleep and feeds */
  timelineLayers?: Layer[];
  /** (owner, F26) light motion on this phone; missing = on. The phone's own Reduce Motion turns it off as well. */
  motion?: 'on' | 'off';
}

/** (owner, F24 stage 2) the timeline's layers: several on together, sleep and feeds by default (most of the value) */
export const LAYERS = ['sleep', 'feed', 'diaper'] as const;
export type Layer = (typeof LAYERS)[number];
export const DEFAULT_LAYERS: Layer[] = ['sleep', 'feed'];
/** The layers on, from what is stored (unknown names dropped; nothing valid = the default), in a fixed order. */
export function layersOn(stored: unknown): Layer[] {
  const on = Array.isArray(stored) ? LAYERS.filter((l) => stored.includes(l)) : [];
  return on.length ? on : [...DEFAULT_LAYERS];
}
/** A tap on a layer: on or off, except the last one on, which stays (an empty timeline says nothing). */
export function toggleLayer(on: readonly Layer[], id: Layer): Layer[] {
  if (!on.includes(id)) return LAYERS.filter((l) => l === id || on.includes(l));
  return on.length === 1 ? [...on] : on.filter((l) => l !== id);
}

export const DEFAULT_PREFS: Prefs = { nightMode: 'auto', nightTint: 'amber', summaryView: 'day', historyView: 'day', questions: {} };

/** An address the app may talk to: https, or plain http only for local development. */
export const isServerUrl = (u: string): boolean => /^https:\/\//.test(u) || /^http:\/\/(127\.0\.0\.1|localhost)/.test(u);

/** The editor's private test address of a script. It only works for the owner inside the browser, never from a phone. */
export const isEditorTestUrl = (u: string): boolean => /\/dev\/?$/.test(u);

/** Setup code: "BL1." + base64url(JSON {u: web app url, k: key}). */
export const decodeSetupCode = (code: string): { url: string; key: string } | null => decodeCode(code, 'BL1.');

/**
 * (family servers) The owner's admin code for one family's server: "BLA." + the same shape. It opens that family's feedback
 * only (read and clear), never its log. Printed by setup() in the family's script, kept only on the owner's phone.
 */
export const decodeAdminCode = (code: string): { url: string; key: string } | null => decodeCode(code, 'BLA.');

function decodeCode(code: string, prefix: string): { url: string; key: string } | null {
  const trimmed = code.trim().replace(/\s+/g, '');
  if (!trimmed.startsWith(prefix)) return null;
  try {
    const b64 = trimmed.slice(4).replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const o = JSON.parse(json) as { u?: unknown; k?: unknown };
    if (typeof o.u !== 'string' || typeof o.k !== 'string' || !isServerUrl(o.u) || o.k.length < 8) return null;
    return { url: o.u, key: o.k };
  } catch {
    return null;
  }
}

export const encodeAdminCode = (url: string, key: string): string => `BLA.${encodeSetupCode(url, key).slice(4)}`;

/**
 * (F29) A permanent caregiver's personal code: "BL2." + the same shape, with the code's secret as the key. Entered in the
 * same field as the family code; the server exchanges it for this device's own key (`join`).
 */
export const decodeCarerCode = (code: string): { url: string; secret: string } | null => {
  const d = decodeCode(code, 'BL2.');
  return d ? { url: d.url, secret: d.key } : null;
};
export const encodeCarerCode = (url: string, secret: string): string => `BL2.${encodeSetupCode(url, secret).slice(4)}`;

/** (F29 stage 2) A babysitter's link: the app's address with `#j=` and the server address and secret (as in a code). */
export const encodeSitterLink = (appUrl: string, url: string, secret: string): string => `${appUrl}#j=${encodeSetupCode(url, secret).slice(4)}`;
export const decodeSitterLink = (hash: string): { url: string; secret: string } | null => {
  if (!hash.startsWith('#j=')) return null;
  const d = decodeCode(`BL3.${hash.slice(3)}`, 'BL3.');
  return d ? { url: d.url, secret: d.key } : null;
};

export function encodeSetupCode(url: string, key: string): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ u: url, k: key }));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `BL1.${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
