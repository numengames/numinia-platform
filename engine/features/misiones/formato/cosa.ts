// cosa@1: a thing you take, use, inspect or mark, and its reader.
import type { Issue, Result } from "../../../packages/core/src/index.ts";
import { altura, apariencia, campos, en, esObjeto, formato, id, numero, objeto, posicion, resultado, SHA, sinY, texto } from "./comprobaciones.ts";
import { ALTURA_MAX, FORMATOS, LIM } from "./comun.ts";
import type { Apariencia } from "./comun.ts";
import { leerDialogo } from "./pnj.ts";
import type { Dialogo } from "./pnj.ts";
import { IDIOMA_MISIONES, textoMision } from "./textos.ts";

export type Marcable = { marcar: string; desechar: string; desmarcar: string; dejar: string; offset: { x: number; y: number; z: number } };
/** P4: the labels of a marcable thing's card when the author says nothing («usted»-neutral: they are buttons) and where its numbered marker floats over it (m). */
export const MARCABLE_POR_DEFECTO: Marcable = { marcar: "Marcar", desechar: "Desechar", desmarcar: "Desmarcar", dejar: "Dejar marcado", offset: { x: 0, y: 0.6, z: 0 } };
/** A thing's `posicion.y` (optional, absolute metres: a thing on a table or held up at chest height, reachable
 * with a hand in VR) and `apariencia.color` (optional «#rrggbb»: the house block in a colour, so two things differ).
 * `apariencia.usada` (optional, U14 (6)): how it looks for a player once THEY did the step that uses it (`usa`/`coge`)
 * in a quest they have or finished — the open chest; absent when the file does not say it.
 * `dialogo` (optional, P3): what you inspect opens this conversation (title = the thing's name); `aviso` is then the «E:»
 * prompt whenever an entrada holds for you («inspeccionar la mancha»). Absent = a thing you only take or use, as always.
 * `marcable` (optional, P4): while a `marca` step of yours is the one to do, its card (the `dialogo`, or a minimal one with its name)
 * ends with «Marcar» / «Desechar» (or «Desmarcar» / «Dejar marcado» when you marked it) and a marked thing shows a numbered yellow
 * marker, for you alone. Absent = nothing of it. */
export type Cosa = { formato: "cosa@1"; id: string; nombre: string; descripcion: string; apariencia: Apariencia & { color: string; usada?: Apariencia }; posicion: { x: number; z: number; y: number }; sinY?: true; radio: number; aviso: string; dialogo?: Dialogo; marcable?: Marcable };

// ---------- cosa@1 ----------
/** One thing's file: what it is called, where it lies, what the prompt says («coger la caja») and how close you must be. */
export function leerCosa(v: unknown, idioma: string = IDIOMA_MISIONES): Result<Cosa> {
  const is: Issue[] = [];
  const o = objeto(v, "", is);
  if (!o) return resultado(is, null as never);
  campos(o, ["formato", "id", "nombre", "descripcion", "apariencia", "posicion", "radio", "aviso", "dialogo", "marcable", "notas"], "", is);
  formato(o, FORMATOS.cosa, is);
  const ap = apariencia(o.apariencia, "apariencia", is, ["color", "usada"]), usada = usadaDe(o.apariencia, ap.escala, is);
  const marcable = leerMarcable(o.marcable, is, idioma);
  return resultado(is, {
    formato: FORMATOS.cosa, id: id(o.id, "id", is), nombre: texto(o.nombre, "nombre", LIM.nombre, is), descripcion: texto(o.descripcion, "descripcion", LIM.descripcionCosa, is, true),
    apariencia: { ...ap, color: color(o.apariencia, is), ...(usada ? { usada } : {}) },
    posicion: { ...posicion(o.posicion, "posicion", is, ["y"]), y: altura(o.posicion, is, ALTURA_MAX) }, ...sinY(o.posicion), radio: numero(o.radio, "radio", 1, 8, is, 2),
    aviso: texto(o.aviso, "aviso", LIM.aviso, is),
    ...(o.dialogo !== undefined ? { dialogo: leerDialogo(o.dialogo, "dialogo", is, true) } : {}), // P3: what you inspect opens this conversation
    ...(marcable ? { marcable } : {}), // P4: it may be marked as evidence
  });
}
/** cosa@1 `marcable` (P4): `true` (the house labels) or `{ "marcar"?, "desechar"?, "desmarcar"?, "dejar"?: label (1–40 bytes), "offset"?: { x, y, z } }`
 * (metres over the thing where its numbered marker floats). `false` or absent = not marcable (nothing is added). */
function leerMarcable(v: unknown, is: Issue[], idioma: string = IDIOMA_MISIONES): Marcable | undefined {
  if (v === undefined || v === false) return undefined;
  const D: Marcable = idioma === IDIOMA_MISIONES ? MARCABLE_POR_DEFECTO : { ...MARCABLE_POR_DEFECTO, marcar: textoMision(idioma, "marcar"), desechar: textoMision(idioma, "desechar"), desmarcar: textoMision(idioma, "desmarcar"), dejar: textoMision(idioma, "dejar") };
  if (v === true) return { ...D, offset: { ...D.offset } };
  const p = "marcable";
  if (!esObjeto(v)) { is.push({ path: p, message: "true (con los textos de la casa: «Marcar» / «Desechar» / «Desmarcar» / «Dejar marcado») o un objeto { \"marcar\": \"…\", \"desechar\": \"…\", \"desmarcar\": \"…\", \"dejar\": \"…\", \"offset\": { \"x\": 0, \"y\": 0.6, \"z\": 0 } }" }); return undefined; }
  const o = v;
  campos(o, ["marcar", "desechar", "desmarcar", "dejar", "offset"], p, is);
  const t = (k: "marcar" | "desechar" | "desmarcar" | "dejar") => (o[k] === undefined ? D[k] : texto(o[k], en(p, k), LIM.marcable, is));
  const off = objeto(o.offset, en(p, "offset"), is, true) ?? {};
  campos(off, ["x", "y", "z"], en(p, "offset"), is);
  const d = (k: "x" | "y" | "z") => numero(off[k], en(en(p, "offset"), k), -5, 5, is, D.offset[k]);
  return { marcar: t("marcar"), desechar: t("desechar"), desmarcar: t("desmarcar"), dejar: t("dejar"), offset: { x: d("x"), y: d("y"), z: d("z") } };
}

const COLOR = /^#[0-9a-f]{6}$/i;
/** cosa@1 `apariencia.color`: «#rrggbb» or nothing (the model's own colours). */
function color(v: unknown, is: Issue[]): string {
  const c = typeof v === "object" && v !== null ? (v as Record<string, unknown>).color : undefined;
  if (c === undefined) return "";
  if (typeof c === "string" && COLOR.test(c)) return c.toLowerCase();
  is.push({ path: "apariencia.color", message: "un color como «#3a7bd5» (# y seis cifras hexadecimales)" });
  return "";
}

/** cosa@1 `apariencia.usada` (U14 (6)): `{ "modelo": "<sha256 of a .glb>", "escala"? }` = how the thing looks for a
 * player once they did the step that uses it (`usa` or `coge`) — the chest open for YOU while the others still see it
 * closed. `escala` is the thing's own when absent. The page decides it from that player's own book (client.ts). */
function usadaDe(v: unknown, escala: number, is: Issue[]): Apariencia | undefined {
  const u = typeof v === "object" && v !== null ? (v as Record<string, unknown>).usada : undefined;
  if (u === undefined) return undefined;
  const p = "apariencia.usada";
  if (!esObjeto(u)) { is.push({ path: p, message: "un objeto { \"modelo\": \"<sha256 de un .glb>\", \"escala\": 1 }: cómo se ve la cosa cuando ya la has usado (el cofre abierto)" }); return undefined; }
  campos(u, ["modelo", "escala"], p, is);
  if (typeof u.modelo !== "string" || !SHA.test(u.modelo)) { is.push({ path: en(p, "modelo"), message: "el sha256 (64 letras hex) del .glb de cómo se ve ya usada (subido al mundo o de la biblioteca)" }); return undefined; }
  return { modelo: u.modelo, escala: numero(u.escala, en(p, "escala"), 0.05, 50, is, escala) };
}
