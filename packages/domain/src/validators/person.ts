/**
 * Who a person is to the platform: the number their data is kept under. Whoever
 * was here first keeps the wallet address as that number (`0x` + 40 hex); a new
 * person gets `per_` + 32 lower case hex.
 *
 * This is for reading a person's number. Where a wallet signs, or where one
 * types a wallet in, only an address will do: do not use these there.
 */

/** A person's number as it arrives: an address in any case, or `per_…`. */
export const PERSON_ID = /^(?:0x[0-9a-fA-F]{40}|per_[0-9a-f]{32})$/;

/** A person's number as the till keeps it: the address in lower case. */
export const STORED_PERSON_ID = /^(?:0x[0-9a-f]{40}|per_[0-9a-f]{32})$/;

export function isPersonId(value: string): boolean {
  return PERSON_ID.test(value);
}

export function isStoredPersonId(value: string): boolean {
  return STORED_PERSON_ID.test(value);
}
