/**
 * (owner, F29 stage 1, 12 Dec 2026) People besides the two parents: permanent caregivers ("מטפלים קבועים"). Each joins with a
 * personal code (`BL2.`) that any of its devices may use for 24 hours after it was made; the server hands each device its own
 * key, so removing a caregiver cuts off every device of that person at once and the parents' family key stays as it is.
 * The spec: `docs/F29_SPEC.md`.
 */

/** Who a device is: a parent (the family key, as before F29), a permanent caregiver or (stage 2) a babysitter (its own key). */
export type Role = 'parent' | 'carer' | 'sitter';

/** (F29 stage 2, owner 12 Dec) At most this many babysitters with access at once. */
export const SITTERS_MAX = 2;
/** A babysitter's access ends this long after the link was made, opened or not. */
export const SITTER_HOURS = 24;
/** A babysitter edits or deletes its own entries up to this long after they were logged (owner, 12 Dec: was 3). */
export const SITTER_EDIT_HOURS = 6;
/** A babysitter sees the entries of this many hours back. */
export const SITTER_HISTORY_HOURS = 48;
/** The default name of a new babysitter: "בייביסיטר 1", "בייביסיטר 2" (the first one not taken). */
export const sitterDefaultName = (taken: (name: string) => boolean): string => {
  for (let i = 1; ; i++) if (!taken(`בייביסיטר ${i}`)) return `בייביסיטר ${i}`;
};
/** How a babysitter's feedback is signed (owner, 12 Dec). */
export const sitterSigned = (name: string): string => `${name} (בייביסיטר)`;

/** At most this many permanent caregivers. */
export const CARERS_MAX = 2;
/** A caregiver's code works for this long after it was made. */
export const INVITE_HOURS = 24;
/** A person's devices are capped (the keys live in one script property of about 9 KB). */
export const DEVICES_MAX = 10;
/** A name is 1 to this many characters, as the parents' names. */
export const NAME_MAX = 20;
/**
 * (security review, stage 2) A name as typed, cleaned: no invisible marks (a right-to-left mark made "דנה" look like a parent
 * yet pass the check), one space between words. The server keeps and compares names in this form; the phone uses it to find
 * the person it just named.
 */
export const cleanName = (raw: string): string => raw.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim();

/** The default name of a new caregiver (owner, 9 Dec): "מטפל/ת 1", "מטפל/ת 2", ... the first one no one has or had. */
export const carerDefaultName = (taken: (name: string) => boolean): string => {
  for (let i = 1; ; i++) if (!taken(`מטפל/ת ${i}`)) return `מטפל/ת ${i}`;
};

/** One caregiver as the parents' and caregivers' screen shows it (no keys, no secrets). */
export interface PersonRow {
  id: string;
  name: string;
  role: 'carer' | 'sitter';
  /** how many devices are connected with this person's key */
  devices: number;
  /** the code's end ('YYYY-MM-DD HH:mm', local) while an unused-or-usable code exists */
  inviteUntil?: string;
  /** (stage 2) a babysitter: when its access ends ('YYYY-MM-DD HH:mm', local) */
  ends?: string;
}

/**
 * (owner, 12 Dec) A rename shows the new name in the history too: entries keep the name they were logged with, and
 * `renamed` (in the settings) maps an old name to the next one. This follows the chain (at most 10 steps, so a cycle cannot hang).
 */
export function currentName(name: string, renamed: Readonly<Record<string, string>> | undefined): string {
  if (!renamed) return name;
  let n = name;
  for (let i = 0; i < 10 && Object.prototype.hasOwnProperty.call(renamed, n); i++) n = renamed[n]!;
  return n;
}

/**
 * The map after renaming `from` to `to`: earlier names of `from` now lead straight to `to`, and `to` stops being an old name
 * (it is somebody's current name again).
 */
export function withRename(renamed: Readonly<Record<string, string>> | undefined, from: string, to: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(renamed ?? {})) if (k !== to) out[k] = v === from ? to : v;
  if (from !== to) out[from] = to;
  delete out[to];
  // (reviewer) it rides in the settings, whose cached copy has a size limit: the oldest renames go first past RENAMED_MAX
  const keys = Object.keys(out);
  for (const k of keys.slice(0, Math.max(0, keys.length - RENAMED_MAX))) delete out[k];
  return out;
}

/** At most this many old names are remembered (a family renames someone a few times in all). */
export const RENAMED_MAX = 20;
