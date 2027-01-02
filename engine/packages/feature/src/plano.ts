// The one list of invisible characters, and the cuts that never split a code point. Every cleaner of people's text starts here.

/** Control (C0, DEL, C1), soft hyphen, zero width, direction, line and paragraph separators, invisible operators, BOM and tag characters.
 * The two joiners U+200C and U+200D stay: emoji and several scripts need them. */
const INVISIBLES = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{e0000}-\u{e007f}]/gu;

/** `t` with every invisible character swapped for `por`; those named in `salvo` (line breaks, tabs) stay. */
export const sinInvisibles = (t: string, por = " ", salvo = ""): string => t.replace(INVISIBLES, (c) => (salvo.includes(c) ? c : por));

/** Anything as one clean line: invisibles and runs of spaces become one space. */
export const unaLinea = (t: unknown): string => sinInvisibles(String(t ?? "").toWellFormed()).replace(/\s+/g, " ").trim();

/** At most `max` UTF-16 units (`max` >= 0), never ending in half a code point. */
export const recorta = (t: string, max: number): string => {
  if (t.length <= max) return t;
  const s = t.slice(0, max);
  return /[\ud800-\udbff]$/.test(s) ? s.slice(0, -1) : s;
};

/** One clean line of at most `max` UTF-8 bytes (`max` >= 3); what does not fit loses whole characters and gains «…». */
export const cortarBytes = (t: unknown, max: number): string => {
  const s = unaLinea(t), enc = new TextEncoder();
  if (enc.encode(s).length <= max) return s;
  let out = ""; for (const ch of s) { if (enc.encode(out + ch).length > max - 3) break; out += ch; }
  return out + "…";
};
