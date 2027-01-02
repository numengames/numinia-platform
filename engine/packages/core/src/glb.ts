// glb: the one walk over a .glb container (a 12-byte header, then chunks). Never throws: it says what is wrong as a
// code plus its numbers, and each caller words the remedy for its reader and decides what the declared length means.

export const GLB_JSON = 0x4e4f534a, GLB_BIN = 0x004e4942;
const MAGIC = 0x46546c67; // "glTF"

/** `short`: under 20 bytes (header plus one chunk header). `length` is what the file says of itself, not checked. */
export type GlbHeader = { ok: true; length: number } | { ok: false; fault: "short" } | { ok: false; fault: "magic" } | { ok: false; fault: "version"; version: number };

export function glbHeader(b: Uint8Array): GlbHeader {
  if (b.length < 20) return { ok: false, fault: "short" };
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) return { ok: false, fault: "magic" };
  const version = dv.getUint32(4, true);
  if (version !== 2) return { ok: false, fault: "version", version };
  return { ok: true, length: dv.getUint32(8, true) };
}

/** `cut`: fewer than 8 bytes left for a chunk header. `overflow`: the chunk says `length` bytes and they do not fit. */
export type GlbStep = { ok: true; type: number; body: Uint8Array } | { ok: false; fault: "cut" } | { ok: false; fault: "overflow"; length: number };

/** The chunks up to byte `end` (never past `b.length`), in file order, one at a time so that a caller's own checks
 * come before any later fault. A fault is the last step. */
export function* glbChunks(b: Uint8Array, end: number): Generator<GlbStep, void> {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let at = 12; at < end;) {
    if (at + 8 > end) { yield { ok: false, fault: "cut" }; return; }
    const length = dv.getUint32(at, true);
    if (at + 8 + length > end) { yield { ok: false, fault: "overflow", length }; return; }
    yield { ok: true, type: dv.getUint32(at + 4, true), body: b.subarray(at + 8, at + 8 + length) };
    at += 8 + length;
  }
}
