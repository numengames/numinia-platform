/**
 * «Tu huella en este mundo»: what the signed-in person has done in a world's adventure, read from
 * GET /api/seasons/progress (lib/season-progress.ts: a door counts as crossed when the wallet holds
 * its free reward). Two facts only — the door crossed or not, which seals are held. Never a
 * percentage and never a «continue»: the data holds neither.
 *
 * Pure and zod-free: a page script imports it. What it reads is the route's answer, untrusted: an
 * answer that is not the route's, or that says nobody is signed in, is no footprint (null) and the
 * page draws nothing.
 */

/** The route's address for a season (Session Zero is `season-000`). */
export const progressAddress = (seasonId: string): string =>
  `/api/seasons/progress?season=${encodeURIComponent(seasonId)}`;

export interface SealHeld {
  readonly id: string;
  readonly held: boolean;
}

export interface Footprint {
  /** The adventure's door is crossed. */
  readonly crossed: boolean;
  /** Each of the adventure's seals, held or not, in the order asked. */
  readonly seals: readonly SealHeld[];
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The route's answer → the footprint of `doorId` with its `sealIds`, or null. */
export function readFootprint(
  json: unknown,
  doorId: string,
  sealIds: readonly string[],
): Footprint | null {
  if (!isRecord(json) || json['signedIn'] !== true) return null;
  const held = json['held'];
  const doors = json['doors'];
  if (!Array.isArray(held) || !Array.isArray(doors)) return null;
  const door = doors.find((entry) => isRecord(entry) && entry['id'] === doorId);
  if (!isRecord(door)) return null;
  return {
    crossed: door['state'] === 'done',
    seals: sealIds.map((id) => ({ id, held: held.includes(id) })),
  };
}
