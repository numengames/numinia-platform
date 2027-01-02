// pnj@1: a person of the world, its round and its dialogue tree (cosa@1 uses the tree too), and its reader.
import type { Issue, Result } from "../../../packages/core/src/index.ts";
import type { ModoRonda, PuntoRonda, Ronda } from "../ronda.ts";
import { altura, campos, condiciones, en, apariencia, formato, ID, id, lista, numero, objeto, posicion, resultado, sinY, texto } from "./comprobaciones.ts";
import { ALTURA_MAX, FORMATOS, MUNDO, LIM } from "./comun.ts";
import type { Apariencia, Condicion } from "./comun.ts";

// P16: a person's round. Its limits and rounding live HERE (not in ronda.ts): the page loads the maths of ronda.ts only when a round comes

export const RONDA = {
  puntosMin: 2, puntosMax: 8,
  pausaMax: 60,            // s
  velMin: 0.3, velMax: 1.4, // m/s: never faster than the page's calm walk (render/vida.ts CAMINA_MS)
  velDefecto: 1.1,         // m/s
  lejosM: 30,              // m: every stop within this of the person's own place (the page knows her only near it)
  cicloMaxS: 7200,         // s: the `rt` field of the event holds up to this; the limits above can never reach it (8 pauses of 60 s + 8 legs of 60 m at 0.3 m/s = 2080 s)
  texto: 300,              // bytes of the stops as the event carries them
} as const;
export const MODOS_RONDA: readonly ModoRonda[] = ["vuelta", "ida_y_vuelta"];

export const r2 = (n: number) => Math.round(n * 100) / 100, r1 = (n: number) => Math.round(n * 10) / 10;
/** The numbers of a stop as the wire keeps them: x, z, y in cm, giro in 0.1°, pausa in 0.1 s. */
export const redondeaPunto = (p: PuntoRonda): PuntoRonda => ({ x: r2(p.x), z: r2(p.z), ...(p.y === undefined ? {} : { y: r2(p.y) }), ...(p.giro === undefined ? {} : { giro: r1(p.giro) }), pausa: r1(p.pausa) });

export const ACCIONES = ["dar_mision", "avanzar_paso", "entregar", "despedir"] as const;
/** The voices a person can have (pnj@1 `voz`): the house's NPC voice takes, a short wordless greeting when you start
 *  talking and a farewell when you stop (features/sonido/catalogo.json: `pnj-saludo-<voz>`, `pnj-despedida-<voz>`). New
 *  voices go at the end: a person without `voz` gets one from its id, and the order decides which. */
export const VOCES_PNJ = ["hombre-joven", "mujer-mayor"] as const;
export type VozPnj = (typeof VOCES_PNJ)[number];
export const LUGAR_LEJOS_M = 30; // P2: how far from its `posicion` a person may stand (the page hears of it while you are within STATE_RADIUS_M of that)

export type Accion = { tipo: "dar_mision" | "avanzar_paso" | "entregar"; mision: string } | { tipo: "despedir" };
/** P17: `neutra` (only ever `true`; absent = false) marks an option without `accion` in a question node that is NOT a wrong answer («can you repeat that?»). */
/** `responde` (written answer, features/clave): choosing this option asks for a typed answer to that clave instead of acting at once; a right answer then does `accion` and goes to `ir`,
 * a wrong one goes to `irFallo` when there is one (else the conversation stays where it is). */
export type Opcion = { texto: string; si: Condicion[]; ir?: string; accion?: Accion; neutra?: true; qa?: PruebaQA; responde?: string; irFallo?: string };
/** QA tests inside a world: an option may say «choosing me is the verdict of this test» (`qa: { prueba, veredicto }`). The server tells the
 * page of the one who chose (event `prueba`); the page reports it to the session log, which keeps it only when the server runs in QA mode
 * (packages/server/src/sesiones.ts, report kind `prueba`; docs/extender/qa-aventura.md). The conversation itself works as without it. */
export const VEREDICTOS_QA = ["pasa", "en_parte", "no_pasa"] as const;
export type PruebaQA = { prueba: string; veredicto: (typeof VEREDICTOS_QA)[number] };
export type Nodo = { texto: string; opciones: Opcion[] };
/** A deterministic conversation: which node opens (the first `entrada` whose `si` holds) and the nodes. A person's or, P3, a
 * thing's. When the LAST entrada also has a `si` and none holds, it cannot be opened (the person says nothing now; the thing
 * is not offered): see `nodoInicial` in maquina.ts. */
export type Dialogo = { entradas: { si: Condicion[]; nodo: string }[]; nodos: Record<string, Nodo> };
/** A person's `posicion.y` (optional, absolute metres, 0–30: the floor of a tower it stands on; 0 when absent). `sinY` is set when the file gave none: it stands on the ground whatever its height.
 * `oficio` (optional, 1–40 bytes; "" when absent): their trade («Carpintero»), a smaller line under the name (U14 (4)).
 * `voz` (optional, one of VOCES_PNJ; "" when absent = chosen from the id, always the same): how they sound when you
 * start and stop talking to them. */
export type Pnj = {
  formato: "pnj@1"; id: string; nombre: string; oficio: string; voz: VozPnj | ""; descripcion: string; apariencia: Apariencia; posicion: { x: number; z: number; y: number }; sinY?: true;
  giro: number; radio: number; dialogo: Dialogo;
  /** P2: breathes and shifts its weight on the page (false = stands still as before). */
  reposo: boolean;
  /** P2: turns its body toward the player who comes within `radio` (false = keeps its `giro`). */
  mira: boolean;
  /** Hidden at the start (false when absent): not drawn, not listed, not offered, not answered, until the cable's `muestra` shows it. */
  oculto: boolean;
  /** P2: where it stands for a player, by that player's quests (the first whose `si` holds); none → `posicion` and `giro`. */
  posiciones: Lugar[];
};
/** One entry of pnj@1 `posiciones`: where the person stands for the player whose quests meet `si` (empty = always), and the yaw it
 * keeps there (`giro`: absent = the person's own). `sinY` as for `posicion`. */
export type Lugar = { si: Condicion[]; posicion: { x: number; z: number; y: number }; sinY?: true; giro?: number;
  /** P16: instead of standing still, she walks this round (from stop to stop, pausing at each) while this entry holds; `posicion` is then
   * the first stop unless the file says otherwise. Absent = she stands at `posicion`, exactly as before. */
  ronda?: Ronda };

// ---------- pnj@1 ----------
/** `cosa`: the tree belongs to a thing (P3), which neither gives quests nor takes deliveries: only `avanzar_paso` and `despedir`. */
function accion(v: unknown, path: string, is: Issue[], cosa = false): Accion | undefined {
  if (v === undefined) return undefined;
  const o = objeto(v, path, is) ?? {};
  campos(o, ["tipo", "mision"], path, is);
  if (o.tipo === "despedir") return { tipo: "despedir" };
  if (cosa && (o.tipo === "dar_mision" || o.tipo === "entregar")) { is.push({ path: en(path, "tipo"), message: `una cosa no da misiones ni recibe entregas (eso lo hace una persona): aquí solo vale \"avanzar_paso\" (cuenta el paso que usa o coge esta cosa) o \"despedir\"` }); return undefined; }
  if (o.tipo === "dar_mision" || o.tipo === "avanzar_paso" || o.tipo === "entregar") return { tipo: o.tipo, mision: id(o.mision, en(path, "mision"), is) };
  is.push({ path: en(path, "tipo"), message: `uno de: ${(cosa ? ["avanzar_paso", "despedir"] : ACCIONES).join(", ")}` });
  return undefined;
}

/** A conversation tree (pnj@1 and, P3, cosa@1 `dialogo`). The FIRST entrada whose `si` holds opens. The last one may have no `si`
 * (what is said when nothing else applies, always valid) or one (then outside that phase it cannot be opened at all). */
export function leerDialogo(v: unknown, path: string, is: Issue[], cosa = false): Dialogo {
  const d = objeto(v, path, is) ?? {};
  campos(d, ["entradas", "nodos"], path, is);
  const nodosO = objeto(d.nodos, `${path}.nodos`, is) ?? {};
  const nodos: Record<string, Nodo> = {};
  const nombresNodos = Object.keys(nodosO);
  if (nombresNodos.length < 1 || nombresNodos.length > LIM.nodos) is.push({ path: `${path}.nodos`, message: `de 1 a ${LIM.nodos} nodos, cada uno con su nombre` });
  for (const k of nombresNodos) {
    const p = `${path}.nodos.${k}`;
    if (!ID.test(k)) is.push({ path: p, message: "el nombre de un nodo: minúsculas, cifras y guiones" });
    const n = objeto(nodosO[k], p, is) ?? {};
    campos(n, ["texto", "opciones"], p, is);
    const opciones = lista(n.opciones, `${p}.opciones`, 0, LIM.opciones, is, true).map((x, i) => {
      const po = `${p}.opciones[${i}]`, oo = objeto(x, po, is) ?? {};
      campos(oo, ["texto", "si", "ir", "accion", "neutra", "qa", "responde", "ir_fallo"], po, is);
      const op: Opcion = { texto: texto(oo.texto, `${po}.texto`, LIM.opcion, is), si: condiciones(oo.si, `${po}.si`, is) };
      if (oo.ir !== undefined) { op.ir = id(oo.ir, `${po}.ir`, is); if (op.ir && !(op.ir in nodosO)) is.push({ path: `${po}.ir`, message: `no hay ningún nodo «${op.ir}» (hay: ${nombresNodos.join(", ")})` }); }
      const ac = accion(oo.accion, `${po}.accion`, is, cosa);
      if (ac) op.accion = ac;
      if (oo.responde !== undefined) op.responde = id(oo.responde, `${po}.responde`, is) || undefined; // written answer: the id of a clave in entorno/claves.json
      if (oo.ir_fallo !== undefined) {
        if (oo.responde === undefined) is.push({ path: `${po}.ir_fallo`, message: "ir_fallo solo vale con responde (el nodo al que va quien se equivoca al escribir la respuesta)" });
        op.irFallo = id(oo.ir_fallo, `${po}.ir_fallo`, is) || undefined;
        if (op.irFallo && !(op.irFallo in nodosO)) is.push({ path: `${po}.ir_fallo`, message: `no hay ningún nodo «${op.irFallo}» (hay: ${nombresNodos.join(", ")})` });
      }
      if (oo.neutra === true) op.neutra = true; // P17: not a wrong answer in a question node
      else if (oo.neutra !== undefined && oo.neutra !== false) is.push({ path: `${po}.neutra`, message: "true (esta opción no cuenta como respuesta errónea en una pregunta: «¿puede repetirlo?») o quítelo" });
      if (oo.qa !== undefined) { // QA tests in the world: the verdict this option stands for
        const q = objeto(oo.qa, `${po}.qa`, is) ?? {};
        campos(q, ["prueba", "veredicto"], `${po}.qa`, is);
        const veredicto = (VEREDICTOS_QA as readonly unknown[]).includes(q.veredicto) ? (q.veredicto as PruebaQA["veredicto"]) : null;
        if (!veredicto) is.push({ path: `${po}.qa.veredicto`, message: `uno de: ${VEREDICTOS_QA.join(", ")}` });
        const prueba = id(q.prueba, `${po}.qa.prueba`, is);
        if (veredicto && prueba) op.qa = { prueba, veredicto };
      }
      return op;
    });
    nodos[k] = { texto: texto(n.texto, `${p}.texto`, LIM.linea, is), opciones };
  }
  const entradas = lista(d.entradas, `${path}.entradas`, 1, LIM.entradas, is).map((x, i) => {
    const p = `${path}.entradas[${i}]`, eo = objeto(x, p, is) ?? {};
    campos(eo, ["si", "nodo"], p, is);
    const nodo = id(eo.nodo, `${p}.nodo`, is);
    if (nodo && !(nodo in nodosO)) is.push({ path: `${p}.nodo`, message: `no hay ningún nodo «${nodo}» (hay: ${nombresNodos.join(", ")})` });
    return { si: condiciones(eo.si, `${p}.si`, is), nodo };
  });
  return { entradas, nodos };
}

/** P16: `ronda` of a `posiciones` entry: `{ "puntos": [{ "x", "z", "y"?, "giro"?, "pausa"? }, …2–8], "velocidad"?: m/s, "modo"?: "vuelta" | "ida_y_vuelta" }`.
 * Returns the round with its numbers rounded as the wire keeps them (cm, 0.1°, 0.1 s), or undefined when it has errors. */
function leerRonda(v: unknown, path: string, base: { x: number; z: number }, is: Issue[]): Ronda | undefined {
  const o = objeto(v, path, is);
  if (!o) return undefined;
  const antes = is.length;
  campos(o, ["puntos", "velocidad", "modo"], path, is);
  const puntos = lista(o.puntos, en(path, "puntos"), RONDA.puntosMin, RONDA.puntosMax, is).map((x, i): PuntoRonda => {
    const p = en(en(path, "puntos"), i), po = objeto(x, p, is) ?? {};
    campos(po, ["x", "z", "y", "giro", "pausa"], p, is);
    const q: PuntoRonda = { x: numero(po.x, en(p, "x"), -MUNDO, MUNDO, is), z: numero(po.z, en(p, "z"), -MUNDO, MUNDO, is), pausa: numero(po.pausa, en(p, "pausa"), 0, RONDA.pausaMax, is, 0) };
    if (po.y !== undefined) q.y = numero(po.y, en(p, "y"), 0, ALTURA_MAX, is);
    if (po.giro !== undefined) q.giro = numero(po.giro, en(p, "giro"), -180, 180, is);
    if (po.x !== undefined && po.z !== undefined && Math.hypot(q.x - base.x, q.z - base.z) > RONDA.lejosM) is.push({ path: p, message: `a ${RONDA.lejosM} m o menos de la «posicion» de la persona (la página sabe de ella solo mientras estás cerca)` });
    return redondeaPunto(q);
  });
  const velocidad = o.velocidad === undefined ? RONDA.velDefecto : numero(o.velocidad, en(path, "velocidad"), RONDA.velMin, RONDA.velMax, is);
  let modo: ModoRonda = "vuelta";
  if (o.modo !== undefined) { if (MODOS_RONDA.includes(o.modo as ModoRonda)) modo = o.modo as ModoRonda; else is.push({ path: en(path, "modo"), message: `uno de: ${MODOS_RONDA.join(", ")} (sin «modo», vuelta: al último punto vuelve al primero)` }); }
  if (is.length > antes) return undefined;
  const ronda: Ronda = { puntos, velocidad: Math.round(velocidad * 100) / 100, modo };
  // a round with no length: every stop in the same place and none with a pause (the same test as `compilar(ronda).ciclo > 0`)
  if (puntos.every((q) => q.pausa === 0 && q.x === puntos[0].x && q.z === puntos[0].z)) { is.push({ path, message: "la ronda no tiene ni recorrido ni pausas: pon puntos distintos o alguna «pausa»" }); return undefined; }
  return ronda;
}

/** One person's file, on its own. The LAST entrada usually has no `si`: it is what the person says when nothing else applies. If
 * it has one (P3), the person has nothing to say outside that phase: no «E» offered and the server refuses the talk. */
export function leerPnj(v: unknown): Result<Pnj> {
  const is: Issue[] = [];
  const o = objeto(v, "", is);
  if (!o) return resultado(is, null as never);
  campos(o, ["formato", "id", "nombre", "oficio", "voz", "descripcion", "apariencia", "posicion", "giro", "radio", "reposo", "mira", "oculto", "posiciones", "dialogo", "notas"], "", is);
  formato(o, FORMATOS.pnj, is);
  const voz: VozPnj | "" = o.voz === undefined ? "" : VOCES_PNJ.includes(o.voz as VozPnj) ? (o.voz as VozPnj) : (is.push({ path: "voz", message: `una de: ${VOCES_PNJ.join(", ")} (sin «voz», una elegida por su id)` }), "");
  const dialogo = leerDialogo(o.dialogo, "dialogo", is);
  const base = { ...posicion(o.posicion, "posicion", is, ["y"]), y: altura(o.posicion, is, ALTURA_MAX) };
  const posiciones = lista(o.posiciones, "posiciones", 1, LIM.lugares, is, true).map((x, i): Lugar => {
    const p = `posiciones[${i}]`, lo = objeto(x, p, is) ?? {};
    campos(lo, ["si", "posicion", "giro", "ronda"], p, is);
    const ronda = lo.ronda === undefined ? undefined : leerRonda(lo.ronda, `${p}.ronda`, base, is); // P16
    const primero = ronda?.puntos[0]; // with a round, `posicion` may be left out: she starts at the first stop
    const dePrimero = lo.posicion === undefined && primero ? { posicion: { x: primero.x, z: primero.z, y: primero.y ?? 0 } } : null;
    const pos = dePrimero ? dePrimero.posicion : { ...posicion(lo.posicion, `${p}.posicion`, is, ["y"]), y: altura(lo.posicion, is, ALTURA_MAX, `${p}.posicion.y`) };
    if (lo.posicion !== undefined && Math.hypot(pos.x - base.x, pos.z - base.z) > LUGAR_LEJOS_M) is.push({ path: `${p}.posicion`, message: `a ${LUGAR_LEJOS_M} m o menos de su «posicion» (la página sabe de una persona solo mientras estás cerca de ella)` });
    const out: Lugar = { si: condiciones(lo.si, `${p}.si`, is), posicion: pos, ...(dePrimero ? (primero?.y === undefined ? { sinY: true as const } : {}) : sinY(lo.posicion)) };
    if (lo.giro !== undefined) out.giro = numero(lo.giro, `${p}.giro`, -180, 180, is);
    if (ronda) out.ronda = ronda;
    return out;
  });
  posiciones.forEach((l, i) => { if (!l.si.length && i < posiciones.length - 1) is.push({ path: `posiciones[${i}].si`, message: "una entrada sin «si» vale siempre: solo puede ser la última (las de después nunca se verían)" }); });
  return resultado(is, {
    formato: FORMATOS.pnj, id: id(o.id, "id", is), nombre: texto(o.nombre, "nombre", LIM.nombre, is), oficio: texto(o.oficio, "oficio", LIM.oficio, is, true), voz, descripcion: texto(o.descripcion, "descripcion", LIM.descripcionCosa, is, true),
    apariencia: apariencia(o.apariencia, "apariencia", is), posicion: base, ...sinY(o.posicion), giro: numero(o.giro, "giro", -180, 180, is, 0),
    radio: numero(o.radio, "radio", 1, 8, is, 3), dialogo,
    reposo: booleano(o.reposo, "reposo", is), mira: booleano(o.mira, "mira", is), oculto: booleano(o.oculto, "oculto", is, false), posiciones,
  });
}

/** An optional switch that is on unless the file says false (P2: pnj@1 `reposo` and `mira`); `defecto` false = off unless the file says true (`oculto`). */
function booleano(v: unknown, path: string, is: Issue[], defecto = true): boolean {
  if (v === undefined) return defecto;
  if (typeof v !== "boolean") { is.push({ path, message: `true o false (sin él, ${defecto})` }); return defecto; }
  return v;
}
