/**
 * (F29 stage 1) The permanent caregivers' secrets on the server: for each person its code (while one is usable) and the keys
 * of its devices, all as SHA-256 hashes, never the secrets themselves. Kept in one script property (`PEOPLE`), so it arrives
 * with the properties every request reads anyway. Pure functions only: `core.ts` wires them to the requests.
 */
import { CARERS_MAX, DEVICES_MAX, INVITE_HOURS, type PersonRow } from '../shared/people';

export interface PersonSecret {
  id: string;
  name: string;
  role: 'carer';
  created: number;
  /** the code: its hash and when it stops working (epoch ms) */
  invite?: { h: string; until: number };
  devices: { h: string; created: number }[];
}

export interface People {
  v: 1;
  people: PersonSecret[];
}

export const NO_PEOPLE: People = { v: 1, people: [] };

/** A device that is not a parent's: who the server says it is. */
export interface Actor {
  role: 'carer';
  id: string;
  name: string;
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
    o.role === 'carer' &&
    Array.isArray(o.devices) &&
    o.devices.every((d) => d && typeof d.h === 'string') &&
    (o.invite === undefined || (typeof o.invite.h === 'string' && typeof o.invite.until === 'number'))
  );
};

/** The person whose device has this key hash, if any. */
export function actorOf(p: People, keyHash: string): Actor | null {
  for (const x of p.people) if (x.devices.some((d) => d.h === keyHash)) return { role: x.role, id: x.id, name: x.name };
  return null;
}

/** The person whose code has this hash and still works. */
export function inviteOf(p: People, codeHash: string, now: number): PersonSecret | null {
  return p.people.find((x) => x.invite && x.invite.h === codeHash && x.invite.until > now) ?? null;
}

export const inviteUntil = (now: number): number => now + INVITE_HOURS * 3_600_000;

export function rowsOf(p: People, now: number, stamp: (ms: number) => string): PersonRow[] {
  return p.people.map((x) => ({
    id: x.id,
    name: x.name,
    role: x.role,
    devices: x.devices.length,
    ...(x.invite && x.invite.until > now ? { inviteUntil: stamp(x.invite.until) } : {}),
  }));
}

export const carersFull = (p: People): boolean => p.people.filter((x) => x.role === 'carer').length >= CARERS_MAX;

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
