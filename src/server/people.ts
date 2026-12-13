/**
 * (F29 stage 1) The permanent caregivers' secrets on the server: for each person its code (while one is usable) and the keys
 * of its devices, all as SHA-256 hashes, never the secrets themselves. Kept in one script property (`PEOPLE`), so it arrives
 * with the properties every request reads anyway. Pure functions only: `core.ts` wires them to the requests.
 */
import { CARERS_MAX, DEVICES_MAX, INVITE_HOURS, SITTERS_MAX, SITTER_HOURS, type PersonRow } from '../shared/people';

export interface PersonSecret {
  id: string;
  name: string;
  role: 'carer' | 'sitter';
  created: number;
  /** (stage 2) a babysitter: when its access ends (epoch ms; set to the moment of "ביטול הגישה" when revoked) */
  ends?: number;
  /**
   * the code: its hash and when it stops working (epoch ms). A babysitter's link works once: after it is opened its hash is
   * kept as `used`, so a second phone is told "already opened" rather than "wrong link". `n` is the hash of the opening
   * phone's own random value and `d` its device's key hash: the same phone may ask again when the answer was lost.
   */
  invite?: { h: string; until: number; used?: true; n?: string; d?: string };
  devices: { h: string; created: number }[];
}

export interface People {
  v: 1;
  people: PersonSecret[];
}

export const NO_PEOPLE: People = { v: 1, people: [] };

/** A device that is not a parent's: who the server says it is. */
export interface Actor {
  role: 'carer' | 'sitter';
  id: string;
  name: string;
  /** a babysitter: when its access ends (epoch ms) */
  ends?: number;
}

/** The server's hashing and secrets (Apps Script's `Utilities` on the server, node's crypto in tests and the mock). */
export interface Crypto {
  /** SHA-256 of the text, as hex */
  hash(s: string): string;
  /** a new random secret (long enough to be a key) */
  newSecret(): string;
}

/** Reads the stored property; anything unreadable is "no people" (a hand edit cannot break the parents' requests). */
export function parsePeople(raw: string | null | undefined): People {
  if (!raw) return NO_PEOPLE;
  try {
    const p = JSON.parse(raw) as People;
    // (security review) a person whose shape is wrong (a hand edit) is left out, rather than failing every caregiver's request
    if (p && p.v === 1 && Array.isArray(p.people)) return { v: 1, people: p.people.filter(wellFormed) };
  } catch {
    /* unreadable: nobody */
  }
  return NO_PEOPLE;
}

const wellFormed = (x: unknown): x is PersonSecret => {
  const o = x as PersonSecret | null;
  return (
    !!o &&
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    (o.role === 'carer' || (o.role === 'sitter' && typeof o.ends === 'number')) &&
    Array.isArray(o.devices) &&
    o.devices.every((d) => d && typeof d.h === 'string') &&
    (o.invite === undefined || (typeof o.invite.h === 'string' && typeof o.invite.until === 'number'))
  );
};

/** The person whose device has this key hash, if any. */
export function actorOf(p: People, keyHash: string): Actor | null {
  for (const x of p.people) if (x.devices.some((d) => d.h === keyHash)) return { role: x.role, id: x.id, name: x.name, ...(x.ends !== undefined ? { ends: x.ends } : {}) };
  return null;
}

/** The person whose code has this hash and still works (a babysitter's: not opened yet). */
export function inviteOf(p: People, codeHash: string, now: number): PersonSecret | null {
  return p.people.find((x) => x.invite && x.invite.h === codeHash && x.invite.until > now && !x.invite.used && (x.ends === undefined || x.ends > now)) ?? null;
}

/** (stage 2) A babysitter's link that was already opened (on some phone), while its access lasts. */
export const usedLinkOf = (p: People, codeHash: string, now: number): PersonSecret | null =>
  p.people.find((x) => x.invite?.used && x.invite.h === codeHash && (x.ends ?? 0) > now) ?? null;

/**
 * (stage 2) A babysitter's access: 24 hours from the link's making, to the whole minute (the phone is told the end as a
 * minute, so its "access ended" screen comes when the server stops answering, not up to a minute earlier).
 */
export const sitterEnds = (now: number): number => Math.floor((now + SITTER_HOURS * 3_600_000) / 60_000) * 60_000;

/** (review) The same phone asking again with the link it opened (its first answer was lost): while the access lasts. */
export const rejoinOf = (p: People, codeHash: string, nonceHash: string, now: number): PersonSecret | null =>
  (nonceHash && p.people.find((x) => x.invite?.used && x.invite.h === codeHash && x.invite.n === nonceHash && (x.ends ?? 0) > now)) || null;

/** Ended babysitters kept (their phones are told "access ended"; usage rows keep the label): at most this many. */
const ENDED_SITTERS_KEPT = 4;

/**
 * (stage 2) Babysitters whose access ended more than a week ago are forgotten, and (security review: invite-and-revoke over
 * and over filled the 9 KB property) no more than four ended ones are kept, the newest.
 */
export const withoutOldSitters = (p: People, now: number): People => {
  const ended = p.people.filter((x) => x.role === 'sitter' && (x.ends ?? 0) <= now).sort((a, b) => (b.ends ?? 0) - (a.ends ?? 0));
  const keep = new Set(ended.filter((x) => (x.ends ?? 0) > now - 7 * 86_400_000).slice(0, ENDED_SITTERS_KEPT));
  return { v: 1, people: p.people.filter((x) => x.role !== 'sitter' || (x.ends ?? 0) > now || keep.has(x)) };
};

export const inviteUntil = (now: number): number => now + INVITE_HOURS * 3_600_000;

export function rowsOf(p: People, now: number, stamp: (ms: number) => string): PersonRow[] {
  return p.people
    .filter((x) => x.role === 'carer' || (x.ends ?? 0) > now) // a babysitter whose access ended is not listed
    .map((x) => ({
      id: x.id,
      name: x.name,
      role: x.role,
      devices: x.devices.length,
      ...(x.invite && x.invite.until > now && !x.invite.used ? { inviteUntil: stamp(x.invite.until) } : {}),
      ...(x.ends !== undefined ? { ends: stamp(x.ends) } : {}),
    }));
}

export const carersFull = (p: People): boolean => p.people.filter((x) => x.role === 'carer').length >= CARERS_MAX;
/** (stage 2) up to two babysitters with access at once */
export const sittersFull = (p: People, now: number): boolean => p.people.filter((x) => x.role === 'sitter' && (x.ends ?? 0) > now).length >= SITTERS_MAX;

/** A device joins: its key is added (the oldest device goes when the person already has the most allowed). */
export function withDevice(p: People, id: string, keyHash: string, now: number): People {
  return {
    v: 1,
    people: p.people.map((x) => (x.id === id ? { ...x, devices: [...x.devices, { h: keyHash, created: now }].slice(-DEVICES_MAX) } : x)),
  };
}

export function withPerson(p: People, id: string, change: (x: PersonSecret) => PersonSecret | null): People {
  const people: PersonSecret[] = [];
  for (const x of p.people) {
    const y = x.id === id ? change(x) : x;
    if (y) people.push(y);
  }
  return { v: 1, people };
}
