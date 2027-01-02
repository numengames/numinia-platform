// intent-care — what an outside AI may do with a verb, declared next to the verb and sent in the catalog. Absent = the same as a person.
// A declaration only: it grants and denies nothing by itself, the server still decides every intent.
import type { Issue } from "../../core/src/index.ts";
import type { Fields } from "../../net/src/index.ts";

export type IntentCare = {
  /** An AI does not send this verb through the generic door: another tool of its own does it, or it is not for an AI (why). */
  reserved?: { tool: string; why?: never } | { why: string; tool?: never };
  /** One value of an enum field that only a person may send. */
  peopleOnly?: { field: string; value: string; why: string };
  /** An AI must confirm before sending: what is lost, said after the verb's name. */
  confirm?: string;
  /** The verb replaces a whole state entry (a fixed key, or the key a field says): what is not said stays as it is; `fixed` goes on top. */
  wholeEntry?: ({ key: string; keyField?: never } | { keyField: string; key?: never }) & { fixed?: Readonly<Record<string, string | number | boolean>> };
};

/** Only the care keys a declaration or a catalog entry carries. */
export const careOf = ({ reserved, peopleOnly, confirm, wholeEntry }: IntentCare): IntentCare =>
  ({ ...(reserved ? { reserved } : {}), ...(peopleOnly ? { peopleOnly } : {}), ...(confirm ? { confirm } : {}), ...(wholeEntry ? { wholeEntry } : {}) });

const said = (t: unknown): boolean => typeof t === "string" && !!t.trim();

/** A care that names a field or a value the verb does not have, or says nothing, is a mistake of the declaration. */
export function checkCare(care: IntentCare, fields: Fields, path: string, issues: Issue[]): void {
  const { reserved: r, peopleOnly: p, confirm, wholeEntry: w } = care;
  if (r !== undefined && !(said(r?.tool) !== said(r?.why))) issues.push({ path: `${path}.reserved`, message: "say one of the two: { tool: \"the tool that does it\" } or { why: \"why an AI does not\" }" });
  if (p !== undefined) {
    const f = fields[p?.field];
    if (f?.kind !== "enum" || !f.values.includes(p.value) || !said(p.why)) issues.push({ path: `${path}.peopleOnly`, message: "{ field: an enum field of this verb, value: one of its values, why }" });
  }
  if (confirm !== undefined && !said(confirm)) issues.push({ path: `${path}.confirm`, message: "say what is lost, e.g. confirm: \"deletes the class totals\"" });
  if (w !== undefined) {
    const oneKey = said(w?.key) !== (w?.keyField !== undefined);
    if (!oneKey || (w.keyField !== undefined && !fields[w.keyField]) || Object.keys(w.fixed ?? {}).some((k) => !fields[k]))
      issues.push({ path: `${path}.wholeEntry`, message: "{ key: \"the state key\" } or { keyField: a field of this verb }, and fixed only with fields of this verb" });
  }
}
