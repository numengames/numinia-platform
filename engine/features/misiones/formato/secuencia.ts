// secuencia@1: the format of a scripted moment and its reader (run time: ../secuencia.ts).
import { SOUNDS } from "../../../packages/feature/src/index.ts"; // U14 (5): a sequence's sounds are the house's
import type { Sound } from "../../../packages/feature/src/index.ts";
import type { Issue, Result } from "../../../packages/core/src/index.ts";
import { campos, en, formato, id, lista, numero, objeto, resultado, SHA, texto, unoDe } from "./comprobaciones.ts";
import { MUNDO } from "./comun.ts";

// ---------- secuencia@1 (U14 (5)): a short scripted moment that only the player who caused it sees ----------
// A step names it (`secuencia`); when the server sees that step done it sends the sequence to that player's pages alone,
// which play it (secuencia.ts): people move (their model, on that page only), extra models show for a while (wings on
// someone's back), lines appear as the page's note, a house sound plays. Nothing of it reaches the simulation or the
// other players, and when it ends every person stands again where the server says.
export const SECUENCIA = "secuencia@1";
export const TIPOS_PISTA = ["mueve", "muestra", "texto", "sonido"] as const; // new kinds go at the end (the wire's enum)
/** secuencia@1's limits: seconds, tracks, keys per `mueve`, metres (height, offset) and bytes (a line). */
export const LIM_SECUENCIA = { duracion: 30, pistas: 16, claves: 12, alto: 60, desplazamiento: 10, texto: 120 } as const;
/** mision@1 `espera`: the most seconds a step may wait before it can be done. */
export const ESPERA_MAX = 60;
export type TipoPista = (typeof TIPOS_PISTA)[number];
/** Where a person is at second `t`: absolute world metres and its yaw (degrees). What a key leaves out is the person's
 * own (its pnj@1 posicion and giro). */
export type Clave = { t: number; x?: number; y?: number; z?: number; giro?: number };
/** `mueve`: a person along a smooth curve through its keys (still before the first, held after the last). `muestra`: a
 * model from `desde` to `hasta`, on a person (`pnj`: `offset` in its frame, its giro + `giro`, its size) or at x, y, z.
 * `texto`: a line as the page's note at `t`. `sonido`: a house sound at `t`. */
export type Pista =
  | { tipo: "mueve"; pnj: string; claves: Clave[] }
  | { tipo: "muestra"; modelo: string; pnj: string; x: number; y: number; z: number; offset: { x: number; y: number; z: number }; giro: number; escala: number; desde: number; hasta: number }
  | { tipo: "texto"; t: number; texto: string }
  | { tipo: "sonido"; t: number; sonido: Sound };
export type Secuencia = { formato: typeof SECUENCIA; id: string; duracion: number; pistas: Pista[] };

/** A moment of the sequence: seconds from 0 to its duracion. */
function momento(v: unknown, path: string, dur: number, is: Issue[], def?: number): number {
  if (v === undefined && def !== undefined) return def;
  if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= dur) return v;
  is.push({ path, message: `un momento de la secuencia en segundos, de 0 a su duracion (${dur})` });
  return def ?? 0;
}
function pista(v: unknown, path: string, dur: number, is: Issue[]): Pista {
  const o = objeto(v, path, is) ?? {}, L = LIM_SECUENCIA;
  const tipo = TIPOS_PISTA.includes(o.tipo as TipoPista) ? (o.tipo as TipoPista) : (is.push({ path: en(path, "tipo"), message: unoDe(TIPOS_PISTA, o.tipo) }), "texto" as const);
  const permite = (...k: string[]) => campos(o, ["tipo", ...k], path, is);
  if (tipo === "mueve") {
    permite("pnj", "claves");
    let antes = -1;
    const claves = lista(o.claves, en(path, "claves"), 1, L.claves, is).map((c, j) => {
      const p = en(en(path, "claves"), j), co = objeto(c, p, is) ?? {};
      campos(co, ["t", "x", "y", "z", "giro"], p, is);
      const n0 = is.length, k: Clave = { t: momento(co.t, en(p, "t"), dur, is) };
      if (is.length === n0 && j > 0 && k.t <= antes) is.push({ path: en(p, "t"), message: `cada clave va después de la anterior (aquí ${k.t} s, la anterior ${antes} s)` });
      antes = Math.max(antes, k.t);
      if (co.x !== undefined) k.x = numero(co.x, en(p, "x"), -MUNDO, MUNDO, is);
      if (co.y !== undefined) k.y = numero(co.y, en(p, "y"), 0, L.alto, is);
      if (co.z !== undefined) k.z = numero(co.z, en(p, "z"), -MUNDO, MUNDO, is);
      if (co.giro !== undefined) k.giro = numero(co.giro, en(p, "giro"), -180, 180, is);
      return k;
    });
    return { tipo, pnj: id(o.pnj, en(path, "pnj"), is), claves };
  }
  if (tipo === "muestra") {
    permite("modelo", "pnj", "x", "y", "z", "offset", "giro", "escala", "desde", "hasta");
    const modelo = typeof o.modelo === "string" && SHA.test(o.modelo) ? o.modelo : (is.push({ path: en(path, "modelo"), message: "el sha256 (64 letras hex) de un .glb que tenga el servidor (de la biblioteca de la casa o subido)" }), "");
    const sigue = o.pnj !== undefined, pnj = sigue ? id(o.pnj, en(path, "pnj"), is) : "";
    if (sigue && (o.x !== undefined || o.y !== undefined || o.z !== undefined)) is.push({ path, message: "o «pnj» (va con esa persona; colócalo con «offset») o «x», «y», «z» (se queda ahí), no los dos" });
    if (!sigue && o.offset !== undefined) is.push({ path: en(path, "offset"), message: "«offset» va con «pnj» (cuánto se aparta de esa persona); sin pnj, pon el sitio en «x», «y», «z»" });
    const off = objeto(o.offset, en(path, "offset"), is, true) ?? {}, D = L.desplazamiento;
    campos(off, ["x", "y", "z"], en(path, "offset"), is);
    const d = (k: string) => numero(off[k], en(en(path, "offset"), k), -D, D, is, 0);
    const desde = momento(o.desde, en(path, "desde"), dur, is, 0), hasta = momento(o.hasta, en(path, "hasta"), dur, is, dur);
    if (hasta <= desde) is.push({ path: en(path, "hasta"), message: `después de «desde» (${desde} s): es cuándo se va` });
    return {
      tipo, modelo, pnj, desde, hasta, offset: { x: d("x"), y: d("y"), z: d("z") },
      x: sigue ? 0 : numero(o.x, en(path, "x"), -MUNDO, MUNDO, is), y: sigue ? 0 : numero(o.y, en(path, "y"), 0, L.alto, is, 0), z: sigue ? 0 : numero(o.z, en(path, "z"), -MUNDO, MUNDO, is),
      giro: numero(o.giro, en(path, "giro"), -180, 180, is, 0), escala: numero(o.escala, en(path, "escala"), 0.05, 50, is, 1),
    };
  }
  if (tipo === "sonido") {
    permite("t", "sonido");
    const sonido = SOUNDS.includes(o.sonido as Sound) ? (o.sonido as Sound) : (is.push({ path: en(path, "sonido"), message: `uno de los sonidos de la casa: ${SOUNDS.join(", ")}` }), SOUNDS[0]);
    return { tipo, t: momento(o.t, en(path, "t"), dur, is), sonido };
  }
  permite("t", "texto");
  return { tipo: "texto", t: momento(o.t, en(path, "t"), dur, is), texto: texto(o.texto, en(path, "texto"), L.texto, is) };
}

/** One sequence file, on its own (the people it moves and the models it shows are checked by cargarAventura). */
export function leerSecuencia(v: unknown): Result<Secuencia> {
  const is: Issue[] = [];
  const o = objeto(v, "", is);
  if (!o) return resultado(is, null as never);
  campos(o, ["formato", "id", "duracion", "pistas", "notas"], "", is);
  formato(o, SECUENCIA, is);
  if (o.notas !== undefined && typeof o.notas !== "string") is.push({ path: "notas", message: "un texto para quien escribe (no se muestra)" });
  const antes = is.length;
  let dur = numero(o.duracion, "duracion", 1, LIM_SECUENCIA.duracion, is);
  if (is.length > antes) dur = LIM_SECUENCIA.duracion; // a bad duracion is said once, not again at every moment
  const pistas = lista(o.pistas, "pistas", 1, LIM_SECUENCIA.pistas, is).map((x, i) => pista(x, en("pistas", i), dur, is));
  // one person, one movement at a time: two `mueve` of the same person may not overlap in time
  pistas.forEach((p, i) => {
    if (p.tipo !== "mueve" || !p.claves.length) return;
    const a0 = p.claves[0].t, a1 = p.claves[p.claves.length - 1].t;
    pistas.slice(0, i).forEach((q, j) => {
      if (q.tipo !== "mueve" || q.pnj !== p.pnj || !q.claves.length) return;
      const b0 = q.claves[0].t, b1 = q.claves[q.claves.length - 1].t;
      if (a0 <= b1 && b0 <= a1) is.push({ path: en("pistas", i), message: `pistas[${j}] ya mueve a «${p.pnj}» de ${b0} a ${b1} s: una persona, un movimiento a la vez (junta sus claves en una pista o sepáralas en el tiempo)` });
    });
  });
  return resultado(is, { formato: SECUENCIA, id: id(o.id, "id", is), duracion: dur, pistas });
}
