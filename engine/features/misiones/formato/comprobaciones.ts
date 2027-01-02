// The small checks every reader is made of: each pushes an issue with its path and returns a usable value.
import { encontrado, explicarJson, quisisteDecir } from "../../../packages/core/src/index.ts";
import type { Issue, Result } from "../../../packages/core/src/index.ts";
import { ALTURA_MAX, ESTADOS, MUNDO } from "./comun.ts";
import type { Apariencia, Condicion, Estado, Fichero } from "./comun.ts";

// ---------- small checks: each pushes an issue with its path and returns a usable value ----------
export type O = Record<string, unknown>;
export const ID = /^[a-z0-9][a-z0-9-]{0,31}$/, SHA = /^[0-9a-f]{64}$/, SENALA = /^[a-z0-9-]{1,32}$/;
/** A signal name for the cable (same shape as the cable's own `senal`): lowercase, digits, `-`, `_`; 1 to 32. */
export const SENAL_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const utf8 = new TextEncoder();
export const bytes = (s: string) => utf8.encode(s).length;
export const esObjeto = (v: unknown): v is O => typeof v === "object" && v !== null && !Array.isArray(v);
export const en = (path: string, k: string | number) => (typeof k === "number" ? `${path}[${k}]` : path ? `${path}.${k}` : k);

export function campos(o: O, permitidos: string[], path: string, is: Issue[]): void {
  for (const k of Object.keys(o)) if (!permitidos.includes(k)) is.push({ path: en(path, k), message: `campo desconocido (aquí van: ${permitidos.join(", ")})${quisisteDecir(k, permitidos)}` });
}
export const unoDe = (lista: readonly string[], v: unknown) => `uno de: ${lista.join(", ")}${encontrado(v)}${quisisteDecir(v, lista)}`;
export function id(v: unknown, path: string, is: Issue[]): string {
  if (typeof v === "string" && ID.test(v)) return v;
  is.push({ path, message: `un id: minúsculas, cifras y guiones, de 1 a 32 (p. ej. "primeros-pasos")${encontrado(v)}` });
  return "";
}
export function texto(v: unknown, path: string, max: number, is: Issue[], opcional = false): string {
  if (opcional && (v === undefined || v === "")) return "";
  if (typeof v !== "string" || !v.trim()) { is.push({ path, message: `un texto de 1 a ${max} bytes${encontrado(v)}` }); return ""; }
  if (bytes(v.trim()) > max) is.push({ path, message: `como mucho ${max} bytes en UTF-8 (las letras con tilde cuentan 2): acórtalo (tiene ${bytes(v.trim())})` });
  return v.trim();
}
export function numero(v: unknown, path: string, min: number, max: number, is: Issue[], def?: number): number {
  if (v === undefined && def !== undefined) return def;
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) { is.push({ path, message: `un número entre ${min} y ${max}${encontrado(v)}` }); return def ?? min; }
  return v;
}
export function objeto(v: unknown, path: string, is: Issue[], opcional = false): O | null {
  if (opcional && v === undefined) return null;
  if (!esObjeto(v)) { is.push({ path, message: `un objeto { … }${encontrado(v)}` }); return null; }
  return v;
}
export function lista(v: unknown, path: string, min: number, max: number, is: Issue[], opcional = false): unknown[] {
  if (opcional && v === undefined) return [];
  if (!Array.isArray(v) || v.length < min || v.length > max) { is.push({ path, message: `una lista [ … ] de ${min} a ${max} elementos${encontrado(v)}` }); return Array.isArray(v) ? v.slice(0, max) : []; }
  return v;
}
export function formato(o: O, esperado: string, is: Issue[]): void {
  if (o.formato !== esperado) is.push({ path: "formato", message: `debe ser "${esperado}" (la primera línea dice qué es el fichero)${encontrado(o.formato)}` });
}
export function posicion(v: unknown, path: string, is: Issue[], otros: string[] = []): { x: number; z: number } {
  const o = objeto(v, path, is);
  if (!o) return { x: 0, z: 0 };
  campos(o, ["x", "z", ...otros], path, is);
  return { x: numero(o.x, en(path, "x"), -MUNDO, MUNDO, is), z: numero(o.z, en(path, "z"), -MUNDO, MUNDO, is) };
}
export function apariencia(v: unknown, path: string, is: Issue[], otros: string[] = []): Apariencia {
  const o = objeto(v, path, is, true);
  if (!o) return { modelo: "", escala: 1 };
  campos(o, ["modelo", "escala", "vrm", ...otros], path, is);
  const modelo = o.modelo === undefined ? "" : typeof o.modelo === "string" && SHA.test(o.modelo) ? o.modelo : (is.push({ path: en(path, "modelo"), message: "el sha256 (64 letras hex) de un .glb de la biblioteca (features/objetos/biblioteca.json) o subido; sin él, el de la casa" }), "");
  if (o.vrm !== undefined && !(typeof o.vrm === "string" && SHA.test(o.vrm))) is.push({ path: en(path, "vrm"), message: "el sha256 de un .vrm (reservado: hoy se dibuja el modelo)" });
  return { modelo, escala: numero(o.escala, en(path, "escala"), 0.05, 50, is, 1) };
}
export function condiciones(v: unknown, path: string, is: Issue[]): Condicion[] {
  if (v === undefined) return [];
  const arr = Array.isArray(v) ? v : [v];
  return arr.map((c, i) => {
    const p = Array.isArray(v) ? en(path, i) : path, o = objeto(c, p, is);
    if (!o) return { mision: "", estado: "activa" as const };
    campos(o, ["mision", "estado", "paso", "tiene"], p, is);
    const estado = ESTADOS.includes(o.estado as Estado) ? (o.estado as Estado) : (is.push({ path: en(p, "estado"), message: unoDe(ESTADOS, o.estado) }), "activa" as const);
    const out: Condicion = { mision: id(o.mision, en(p, "mision"), is), estado };
    if (o.paso !== undefined) out.paso = id(o.paso, en(p, "paso"), is);
    if (o.tiene !== undefined) out.tiene = id(o.tiene, en(p, "tiene"), is);
    if ((out.paso || out.tiene) && estado !== "activa") is.push({ path: p, message: "paso y tiene solo valen con estado \"activa\"" });
    return out;
  });
}
export const parse = (f: Fichero, is: Issue[]): unknown => {
  try { return JSON.parse(f.texto); } catch (e) { is.push({ path: "", message: `no es JSON válido: ${explicarJson(f.texto, e)}` }); return null; }
};
export const resultado = <T>(is: Issue[], v: T): Result<T> => (is.length ? { ok: false, issues: is } : { ok: true, value: v });

/** `{ sinY: true }` when a position gave no `y` (it then stands on the ground); nothing otherwise. */
export const sinY = (v: unknown): { sinY?: true } => (typeof v === "object" && v !== null && (v as Record<string, unknown>).y === undefined ? { sinY: true } : {});
/** `posicion.y` of a person (pnj@1) or a thing (cosa@1): absolute metres, 0–ALTURA_MAX (a hand's height, a
 * table, or the floor of a tower); 0 when absent. Both formats share the cap. */
export function altura(v: unknown, is: Issue[], max = ALTURA_MAX, path = "posicion.y"): number {
  const o = typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
  return o.y === undefined ? 0 : numero(o.y, path, 0, max, is, 0);
}

/** Cut a text to at most `max` UTF-8 bytes without breaking a character (what goes on the wire). */
export function corta(s: string, max: number): string {
  if (bytes(s) <= max) return s;
  let out = "";
  for (const ch of s) { if (bytes(out + ch) > max - 3) break; out += ch; }
  return out + "...";
}
