// net: the other core messages (input, heartbeat, ping, welcome, report, identity, pass, conditions, reading), encode and decode.
import { BitWriter, BitReader } from "./bits.ts";
import { MSG, WIRE_FORMAT, REPORT_MAX, IDENTIDAD_MAX, PASE_MAX } from "./index.ts";

const utf8enc = new TextEncoder(), utf8dec = new TextDecoder();

/** INPUT: one per client tick. The server knows who sent it; mx/mz are int8 stick axes; buttons is one byte of
 * BTN_* bits (J2, additive: a 5-byte input from before J2 is still valid and means no buttons). */
export function encodeInput(seq: number, mx: number, mz: number, buttons = 0): Uint8Array {
  const w = new BitWriter(6); w.write(MSG.INPUT, 8); w.write(seq & 0xffff, 16); w.write(mx & 0xff, 8); w.write(mz & 0xff, 8); w.write(buttons & 0xff, 8); return w.finish();
}
export function decodeInput(bytes: Uint8Array): { seq: number; mx: number; mz: number; buttons: number } {
  const r = new BitReader(bytes); r.read(8);
  const seq = r.read(16), mx = (r.read(8) << 24) >> 24, mz = (r.read(8) << 24) >> 24;
  return { seq, mx, mz, buttons: bytes.length > 5 ? r.read(8) : 0 };
}

/** t_9cb3f636: the client's heartbeat, a few times a second: 2 bytes. `oculta` = the page is in a background tab (its timers run
 * slowly there, so the server waits much longer before it calls it gone). Anything the client sends counts as a sign of life;
 * this is the one that is sent when it has nothing else to say. H1 (additive): `activo` = since the last beat the page saw a REAL gesture (a key,
 * a click, a touch, a controller press); then the beat has a third byte, 1. A beat without it is the two bytes it always was. */
export const encodeLatido = (oculta = false, activo = false): Uint8Array => new Uint8Array(activo ? [MSG.LATIDO, oculta ? 1 : 0, 1] : [MSG.LATIDO, oculta ? 1 : 0]);
export const decodeLatido = (bytes: Uint8Array): { oculta: boolean; activo?: true } | null => {
  if (bytes[0] !== MSG.LATIDO || (bytes.length !== 2 && bytes.length !== 3)) return null;
  return bytes.length === 3 && bytes[2] === 1 ? { oculta: bytes[1] === 1, activo: true } : { oculta: bytes[1] === 1 };
};
export const encodePing = (t: number): Uint8Array => { const w = new BitWriter(5); w.write(MSG.PING, 8); w.write(t >>> 0, 32); return w.finish(); };
export const encodePong = (t: number): Uint8Array => { const w = new BitWriter(5); w.write(MSG.PONG, 8); w.write(t >>> 0, 32); return w.finish(); };
export const decodeTime = (bytes: Uint8Array): number => { const r = new BitReader(bytes); r.read(8); return r.read(32); };

/** WELCOME: who you are, where you start, the reference run for the determinism probe, and (J2, one byte added at
 * the end) the server's wire format: 0 when absent, i.e. a server from before J2. */
export type Welcome = { entity: number; tick: number; x: number; z: number; ref: { seed: number; ticks: number; n: number; hash: number }; format?: number };
export function encodeWelcome(m: Welcome): Uint8Array {
  const w = new BitWriter(32);
  w.write(MSG.WELCOME, 8); w.write(m.entity, 16); w.write(m.tick, 32); w.write(m.x, 32); w.write(m.z, 32);
  w.write(m.ref.seed, 32); w.write(m.ref.ticks, 32); w.write(m.ref.n, 16); w.write(m.ref.hash, 32);
  w.write(m.format ?? WIRE_FORMAT, 8);
  return w.finish();
}
export function decodeWelcome(bytes: Uint8Array): Welcome {
  const r = new BitReader(bytes); r.read(8);
  const entity = r.read(16), tick = r.read(32), x = r.readSigned32(), z = r.readSigned32();
  const ref = { seed: r.read(32), ticks: r.read(32), n: r.read(16), hash: r.read(32) };
  return { entity, tick, x, z, ref, format: r.read(8) };
}

/** 16-bit sequence comparison with wrap-around: is a newer than b? */
export const seqNewer = (a: number, b: number): boolean => { const d = (a - b) & 0xffff; return d !== 0 && d < 0x8000; };

// ---------- REPORT (T1): one JSON object, at most REPORT_MAX bytes; the server keeps only the keys it knows ----------
/** null when the object does not fit: drop the longest texts and try again. */
export function encodeReport(report: Record<string, unknown>): Uint8Array | null {
  const json = utf8enc.encode(JSON.stringify(report));
  if (json.length + 1 > REPORT_MAX) return null;
  const out = new Uint8Array(json.length + 1); out[0] = MSG.REPORT; out.set(json, 1); return out;
}
/** null for anything that is not a JSON object (never throws). */
export function decodeReport(bytes: Uint8Array): Record<string, unknown> | null {
  if (bytes[0] !== MSG.REPORT || bytes.length > REPORT_MAX) return null;
  try { const o = JSON.parse(utf8dec.decode(bytes.subarray(1))); return o && typeof o === "object" && !Array.isArray(o) ? o : null; }
  catch { return null; }
}
// ---------- IDENTITY (I1): a guest token, no personal data (instance/identidad.ts) ----------
/** page -> server: the token this browser kept, or "" to ask for one. */
export function encodeIdentityRequest(token: string): Uint8Array {
  const t = utf8enc.encode(token.slice(0, IDENTIDAD_MAX));
  const out = new Uint8Array(t.length + 1); out[0] = MSG.IDENTITY; out.set(t, 1); return out;
}
export function decodeIdentityRequest(bytes: Uint8Array): string | null {
  if (bytes[0] !== MSG.IDENTITY || bytes.length > IDENTIDAD_MAX + 1) return null;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(1)); } catch { return null; }
}
export type Identity = { token: string; id: string; nombre: string };
/** server -> page: who you are here (keep the token for the next visit). */
export function encodeIdentity(i: Identity): Uint8Array {
  const j = utf8enc.encode(JSON.stringify(i));
  const out = new Uint8Array(j.length + 1); out[0] = MSG.IDENTITY; out.set(j, 1); return out;
}
export function decodeIdentity(bytes: Uint8Array): Identity | null {
  try { const o = JSON.parse(utf8dec.decode(bytes.subarray(1))); return typeof o?.token === "string" && typeof o?.id === "string" && typeof o?.nombre === "string" ? o : null; }
  catch { return null; }
}
// ---------- PASE (H3b, additive type 12): numinia.com's world pass, page -> server, before IDENTITY ----------
// A pass is a compact JWS (header.payload.signature, base64url) of 600-1100 bytes, ~1.3 KB with 5 roles: it does not fit
// IDENTITY (120 B) nor the old 1024-byte WebSocket frame. Own message, own cap; IDENTITY and its 120 B stay untouched.
//   page -> server: [12, token as ASCII…]   (once per connection, before IDENTITY; the server answers nothing: IDENTITY's answer says who you are)
const PASE_FORMA = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
/** null when the token is not shaped like a compact JWS or does not fit PASE_MAX (the page then sends nothing). */
export function encodePase(token: string): Uint8Array | null {
  if (token.length + 1 > PASE_MAX || !PASE_FORMA.test(token)) return null;
  const out = new Uint8Array(token.length + 1); out[0] = MSG.PASE;
  for (let i = 0; i < token.length; i++) out[i + 1] = token.charCodeAt(i);
  return out;
}
/** The token, or null for anything that is not a well-shaped PASE of at most PASE_MAX bytes (never throws). */
export function decodePase(bytes: Uint8Array): string | null {
  if (bytes[0] !== MSG.PASE || bytes.length < 6 || bytes.length > PASE_MAX) return null;
  let s = "";
  for (let i = 1; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return PASE_FORMA.test(s) ? s : null;
}
// ---------- CONDICIONES (13) and ACEPTAR (14), condiciones/c2 (additive): the conditions of entry and their gate ----------
// The text lives in the world's aventura/condiciones.json (condiciones@1, packages/server/src/condiciones.ts). Two kinds of point:
// `norma` (the service's terms: a mandatory one closes the gate until accepted) and `datos` (optional data permissions: refusing
// them NEVER closes the gate, EDPB 05/2020 §39). The server decides (the gate is off unless the world turns it on).
//   server -> page  [13, JSON CondicionesMensaje]   sent by itself after IDENTITY when the gate is on, and whenever asked
//   page -> server  [13]                            (one byte) «send me the conditions and where I stand»: answered at any time
//   page -> server  [14, JSON {versiones, datos}]   what you accept; answered with a CondicionesMensaje WITHOUT `capas`
export type CondicionesPunto = { id: string; titulo: string; texto: string; obligatorio: boolean; tipo: "norma" | "datos" };
/** c6 (additive): what changed in one layer since the version this person accepted. Only present when they accepted ANOTHER version of
 * this layer before and the server kept its fingerprints; an old page ignores it and simply shows everything. A `datos` point that is
 * `nuevo` or `cambiado` is offered with its box EMPTY (a changed point loses the permission given before); one that is not listed
 * here was not changed: nothing is asked again and what the person said stays. `antes` = the previous titles of `cambiados` and `quitados`. */
export type CondicionesCambios = { desde: string; nuevos: string[]; cambiados: string[]; quitados: string[]; antes?: Record<string, string> };
export type CondicionesCapa = { capa: string; nombre?: string; version: string; puntos: CondicionesPunto[]; cambios?: CondicionesCambios };
export type CondicionesAceptado = { versiones: Record<string, string>; datos: string[]; en: string };
export type CondicionesMensaje = {
  formato: "condiciones-estado@1";
  puerta: boolean;                  // the world's gate is on
  abierta: boolean;                 // you may move, talk, build…: gate off, or every layer with a mandatory norma accepted at its current version
  faltan: string[];                 // the layers (`capa`) whose current version you still have to accept
  aceptado: CondicionesAceptado | null; // what the server keeps of you (the layers' versions you accepted, the data points you said yes to, UTC)
  capas?: CondicionesCapa[];        // the whole text: only in the offer (on entering, and when asked), not in the answer to ACEPTAR
  porPase?: string[];               // w5 (additive): the layers whose NORMS count as accepted because the signed pass said so (numinia.com); their `puntos` in `capas` are only the data points, or the layer is not there
};
/** What a page may accept in ACEPTAR: `versiones` = capa -> the version it read; `datos` = ids of the `datos` points it ticked. */
export type Aceptacion = { versiones: Record<string, string>; datos: string[] };
/** Largest ACEPTAR frame (the type byte included): under WS_FRAME_MAX. */
export const ACEPTAR_MAX = 900;
const ACEPTAR_CAPAS_MAX = 4, ACEPTAR_DATOS_MAX = 40, ACEPTAR_TEXTO_MAX = 40;
/** page -> server: «send me the conditions». */
export const encodePedirCondiciones = (): Uint8Array => new Uint8Array([MSG.CONDICIONES]);
/** server -> page. */
export function encodeCondiciones(m: CondicionesMensaje): Uint8Array {
  const j = utf8enc.encode(JSON.stringify(m));
  const out = new Uint8Array(j.length + 1); out[0] = MSG.CONDICIONES; out.set(j, 1); return out;
}
/** null for anything that is not a CondicionesMensaje (never throws). */
export function decodeCondiciones(bytes: Uint8Array): CondicionesMensaje | null {
  if (bytes[0] !== MSG.CONDICIONES || bytes.length < 2) return null;
  try {
    const o = JSON.parse(utf8dec.decode(bytes.subarray(1)));
    return o && o.formato === "condiciones-estado@1" && typeof o.puerta === "boolean" && typeof o.abierta === "boolean" && Array.isArray(o.faltan) ? o : null;
  } catch { return null; }
}
/** page -> server. null when it does not fit ACEPTAR_MAX. */
export function encodeAceptar(a: Aceptacion): Uint8Array | null {
  const j = utf8enc.encode(JSON.stringify({ versiones: a.versiones, datos: a.datos }));
  if (j.length + 1 > ACEPTAR_MAX) return null;
  const out = new Uint8Array(j.length + 1); out[0] = MSG.ACEPTAR; out.set(j, 1); return out;
}
/** The acceptance, or null when it is not `{versiones: {capa: version}, datos: [id…]}` within the caps (never throws). */
export function decodeAceptar(bytes: Uint8Array): Aceptacion | null {
  if (bytes[0] !== MSG.ACEPTAR || bytes.length < 2 || bytes.length > ACEPTAR_MAX) return null;
  try {
    const o = JSON.parse(utf8dec.decode(bytes.subarray(1)));
    const v = o?.versiones, d = o?.datos ?? [];
    if (!v || typeof v !== "object" || Array.isArray(v) || !Array.isArray(d) || d.length > ACEPTAR_DATOS_MAX) return null;
    const ks = Object.keys(v);
    if (ks.length > ACEPTAR_CAPAS_MAX || ks.some((k) => typeof v[k] !== "string" || v[k].length > ACEPTAR_TEXTO_MAX)) return null;
    if (d.some((x: unknown) => typeof x !== "string" || x.length > ACEPTAR_TEXTO_MAX)) return null;
    return { versiones: Object.fromEntries(ks.map((k) => [k, v[k]])), datos: d };
  } catch { return null; }
}

// ---------- LEYENDO (15), condiciones/c5 (additive): who is still reading the norms ----------
// With the gate on, a person who has not been let through yet stands inside a bubble for everybody else. The state of one entity is
// sent ONLY when it changes (arrives and has to read; accepts; leaves) and once, as a list, to someone who connects: nothing per tick, no
// bytes in the snapshot, nothing at all in a world whose gate is off. A page keeps the set and draws a bubble over each member it sees.
//   server -> page  [15, (entity u16 big-endian, state u8)…]   state 1 = reading now, 0 = no longer (accepted or gone)
// 3 bytes per entity + the type byte: a change is 4 bytes; the list is capped so a frame stays under WS_FRAME_MAX.
export type Leyendo = { entidad: number; leyendo: boolean };
export const LEYENDO_POR_MENSAJE = 300; // 1 + 300×3 = 901 bytes: under WS_FRAME_MAX
/** server -> page. At most LEYENDO_POR_MENSAJE entries (the caller splits longer lists); null when empty (nothing is sent for «no change»). */
export function encodeLeyendo(l: readonly Leyendo[]): Uint8Array | null {
  const n = Math.min(l.length, LEYENDO_POR_MENSAJE);
  if (n === 0) return null;
  const out = new Uint8Array(1 + 3 * n); out[0] = MSG.LEYENDO;
  for (let i = 0; i < n; i++) { const e = l[i].entidad & 0xffff; out[1 + 3 * i] = e >> 8; out[2 + 3 * i] = e & 0xff; out[3 + 3 * i] = l[i].leyendo ? 1 : 0; }
  return out;
}
/** null for anything that is not a whole LEYENDO (wrong type, empty, a length that is not 1 + 3n, a state other than 0/1); never throws. */
export function decodeLeyendo(bytes: Uint8Array): Leyendo[] | null {
  if (bytes[0] !== MSG.LEYENDO || bytes.length < 4 || (bytes.length - 1) % 3 !== 0 || bytes.length > 1 + 3 * LEYENDO_POR_MENSAJE) return null;
  const out: Leyendo[] = [];
  for (let i = 1; i < bytes.length; i += 3) {
    if (bytes[i + 2] > 1) return null;
    out.push({ entidad: (bytes[i] << 8) | bytes[i + 1], leyendo: bytes[i + 2] === 1 });
  }
  return out;
}
