/**
 * The name and the summary the house writes over a community of the register:
 * the pure part. Read as untrusted; a malformed field is a problem in words,
 * never a throw. The store reads these words (its lib/community-fields.ts).
 */

import { COMMUNITY_NAME_MAX, COMMUNITY_SUMMARY_MAX } from './community-cards';

export const COMMUNITY_FIELDS_PROBLEMS = {
  community: 'communityId must be a community id',
  name: 'name must be 1 to 80 characters, with no leading or trailing blank',
  summary: 'summary must be 1 to 600 characters, with no leading or trailing blank',
  nothing: 'body must send name and/or summary',
  notHouse: 'only the house edits a community’s card',
  hasOwner: 'that community has a titular already: ask the community to edit its own page',
} as const;

// eslint-disable-next-line no-control-regex -- deliberately matches control characters to reject them
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/;

function isText(value: unknown, max: number): value is string {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    value.length >= 1 &&
    value.length <= max &&
    !CONTROL_CHAR.test(value)
  );
}

export type FieldsRead =
  | { readonly ok: true; readonly name: string | null; readonly summary: string | null }
  | { readonly ok: false; readonly problems: readonly string[] };

/** What the house sends to change: a piece left out is null, and keeps what it said. */
export function readCommunityFields(value: unknown): FieldsRead {
  const { name, summary } = (typeof value === 'object' && value !== null ? value : {}) as Readonly<
    Record<string, unknown>
  >;
  if (name === undefined && summary === undefined) {
    return { ok: false, problems: [COMMUNITY_FIELDS_PROBLEMS.nothing] };
  }
  const goodName = name === undefined ? null : isText(name, COMMUNITY_NAME_MAX) && name;
  const goodSummary =
    summary === undefined ? null : isText(summary, COMMUNITY_SUMMARY_MAX) && summary;
  if (goodName === false || goodSummary === false) {
    return {
      ok: false,
      problems: [
        ...(goodName === false ? [COMMUNITY_FIELDS_PROBLEMS.name] : []),
        ...(goodSummary === false ? [COMMUNITY_FIELDS_PROBLEMS.summary] : []),
      ],
    };
  }
  return { ok: true, name: goodName, summary: goodSummary };
}
