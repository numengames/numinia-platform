// The catalog the server sends once per join, and the bytes of CATALOG, FEATURE and STATE on the wire.
import { defineSchema } from "../../schema/src/index.ts";
import type { Schema } from "../../schema/src/index.ts";
import { MSG, BitWriter, BitReader, writeFields, readFields } from "../../net/src/index.ts";
import type { Fields } from "../../net/src/index.ts";
import { careOf } from "./intent-care.ts";
import type { IntentCare } from "./intent-care.ts";
import type { Announce, Card, Feature, IntentDecl, Level, MessageDecl, Rate } from "./declaracion.ts";
import { DEFAULT_RATE, STATE_KEY_BYTES, STATE_RADIUS_M } from "./topes.ts";

// ---------- catalog: what the server runs, sent once per join; agents read their verbs here ----------
export type CatalogEntry = { index: number; feature: string; kind: "intent" | "event"; name: string; describe: string; fields: Fields; rate?: Rate; spoken?: string; announce?: Announce | "silent" } & IntentCare;
export type CatalogFeature = { id: string; version: number; describe: string; level: Level; intents: CatalogEntry[]; events: CatalogEntry[]; state: { describe: string; fields: Fields; card?: Card; radius?: number } | null };
export type Catalog = { schema: "numinia-engine/catalog@1"; features: CatalogFeature[]; idioma?: "en" }; // idioma: the world speaks English; an AI door translates what it reads (agent/textos.ts)
export type Entry = CatalogEntry & { schema: Schema };

/** Number every message: features in list order, then intents, then events, in declaration order. */
export function buildCatalog(features: readonly Feature[], log: (l: string) => void = () => {}): { catalog: Catalog; entries: Entry[]; used: Feature[] } {
  const entries: Entry[] = [], out: CatalogFeature[] = [], used: Feature[] = [], seen = new Set<string>();
  for (const f of features) {
    if (f.issues.length) { log(`[funciones] '${f.id}' no se carga: ${f.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`); continue; }
    if (seen.has(f.id)) { log(`[funciones] '${f.id}' está dos veces en la lista; uso la primera`); continue; }
    seen.add(f.id); used.push(f);
    const cf: CatalogFeature = { id: f.id, version: f.version, describe: f.describe, level: f.level, intents: [], events: [], state: f.state ? { describe: f.state.describe, fields: f.state.fields, ...(f.state.card ? { card: f.state.card, radius: f.state.radius ?? STATE_RADIUS_M } : {}) } : null };
    for (const kind of ["intent", "event"] as const) {
      for (const [name, m] of Object.entries((kind === "intent" ? f.intents : f.events) ?? {})) {
        const mm = m as MessageDecl;
        const e: Entry = { index: entries.length, feature: f.id, kind, name, describe: m.describe, fields: m.fields, ...(kind === "intent" ? { rate: mm.rate ?? DEFAULT_RATE, spoken: mm.spoken, ...careOf(m as IntentDecl) } : { announce: mm.announce }), schema: defineSchema(`${f.id}.${name}`, f.version, m.fields) };
        entries.push(e);
        const { schema: _s, ...plain } = e;
        (kind === "intent" ? cf.intents : cf.events).push(plain);
      }
    }
    out.push(cf);
  }
  return { catalog: { schema: "numinia-engine/catalog@1", features: out }, entries, used };
}

const utf8enc = new TextEncoder(), utf8dec = new TextDecoder();
export function encodeCatalog(c: Catalog): Uint8Array {
  const json = utf8enc.encode(JSON.stringify(c));
  const out = new Uint8Array(json.length + 1); out[0] = MSG.CATALOG; out.set(json, 1); return out;
}
export function decodeCatalog(bytes: Uint8Array): Catalog | null {
  try { const c = JSON.parse(utf8dec.decode(bytes.subarray(1))); return c?.schema === "numinia-engine/catalog@1" && Array.isArray(c.features) ? c : null; }
  catch { return null; }
}

/** FEATURE: type, message index (16 bits), then the fields in declaration order. */
export function encodeFeatureMessage(index: number, fields: Fields, value: Record<string, unknown>): Uint8Array {
  const w = new BitWriter(16); w.write(MSG.FEATURE, 8); w.write(index, 16); writeFields(w, fields, value); return w.finish();
}
export const featureIndex = (bytes: Uint8Array): number => (bytes.length >= 3 ? (bytes[1] << 8) | bytes[2] : -1);
export function decodeFeatureMessage(bytes: Uint8Array, fields: Fields): Record<string, unknown> | null {
  const r = new BitReader(bytes); r.read(8); r.read(16); return readFields(r, fields);
}

/** STATE: type, feature position in the catalog (16 bits), op (1 set, 2 delete), key, value if set. */
const KEY: Fields = { key: { kind: "text", maxBytes: STATE_KEY_BYTES } };
export function encodeState(featurePos: number, key: string, fields: Fields | null, value?: Record<string, unknown>): Uint8Array {
  const w = new BitWriter(32); w.write(MSG.STATE, 8); w.write(featurePos, 16); w.write(value ? 1 : 2, 8);
  writeFields(w, KEY, { key }); if (value && fields) writeFields(w, fields, value); return w.finish();
}
export function decodeState(bytes: Uint8Array, fieldsOf: (pos: number) => Fields | null): { pos: number; key: string; value: Record<string, unknown> | null } | null {
  const r = new BitReader(bytes); r.read(8);
  const pos = r.read(16), op = r.read(8), k = readFields(r, KEY);
  if (!k || (op !== 1 && op !== 2)) return null;
  if (op === 2) return { pos, key: String(k.key), value: null };
  const fields = fieldsOf(pos); if (!fields) return null;
  const value = readFields(r, fields);
  return value ? { pos, key: String(k.key), value } : null;
}
