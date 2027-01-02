// trampolin — server part (PZ1, PZ1B). The server owns every launch, and the launch is INSIDE the simulation step (sim 12, `step` in packages/sim):
// a body on its feet, on the floor, inside a pad's disc, with no cooldown, is thrown up before its input is applied, to the height the builder
// set (v = √(2·g·h), Q16.16 integers, replayable). The owner's page runs the very same step on the very same pads (their state reaches it for
// drawing), so the takeoff shows at once and the server's answer agrees: no round trip, no correction. This part publishes the pads (state +
// card), keeps the Features switch, and tells people about each launch the simulation made (`api.lanzamientos()`). A person is not thrown again
// for 0.5 s of applied inputs (PAD_ENFRIA_TICKS), so standing on a pad does not machine-gun. A world without trampolines.json has no pads, the
// simulation holds none and its fingerprint is what it was. Nothing a page says moves anyone.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { NO_PUEDE, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { ALTURA_DEFECTO_M, ALTURA_MAX_M, EMPUJE_MAX_M_S, ALTURA_MIN_M, AVISA_TICKS, PLATAFORMAS_MAX, RADIO_DEFECTO_M, RADIO_MAX_M, RADIO_MIN_M, VER_M, trampolin } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { cortar, num } from "../valores.ts";

export type Plataforma = { id: string; x: number; y: number; z: number; radio: number; altura: number; empuje?: number; dx?: number; dz?: number; losa?: boolean; etiqueta: string };
export type Opciones = { plataformas?: Plataforma[]; activa?: boolean };
export const FICHERO = "trampolines.json", ESQUEMA = "numinia-engine/trampolines@1";
const redondear = (n: number, d = 100): number => Math.round(n * d) / d;

/** `entorno/trampolines.json` (numinia-engine/trampolines@1): { activa?, plataformas: [{ id?, x, y?, z, radio?, altura?, empuje?, dx?, dz?, losa?, etiqueta? }] }. `losa: false` = no generated slab is drawn for this pad (default true: as before).
 * `empuje` (m/s, 0–20) pushes sideways along (dx, dz) (any length, turned into a unit vector here); with it `altura` may be 0 (a flat boost pad).
 * Each wrong pad is left out with its path and how to fix it (never throws). No file = off (null). */
export function leerTrampolines(crudo: unknown): { valor: Opciones; problemas: string[] } | null {
  if (crudo === undefined || crudo === null) return null;
  const problemas: string[] = [];
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor: { activa: false, plataformas: [] }, problemas: ["trampolines.json debe ser un objeto { activa, plataformas }"] };
  const o = crudo as Record<string, unknown>;
  if (o.activa !== undefined && typeof o.activa !== "boolean") problemas.push("activa: debe ser true o false");
  if (o.plataformas !== undefined && !Array.isArray(o.plataformas)) problemas.push("plataformas: debe ser una lista de { id, x, y, z, radio, altura }");
  const lista: Plataforma[] = [], vistos = new Set<string>();
  let sobran = 0;
  (Array.isArray(o.plataformas) ? o.plataformas : []).forEach((s, i) => {
    const t = (s ?? {}) as Record<string, unknown>, x = num(t.x), z = num(t.z);
    if (x === null || z === null || Math.abs(x) > 2000 || Math.abs(z) > 2000) { problemas.push(`plataformas[${i}]: x y z en metros (entre -2000 y 2000)`); return; }
    if (lista.length >= PLATAFORMAS_MAX) { if (!sobran++) problemas.push(`plataformas: como mucho ${PLATAFORMAS_MAX} (las demás no se usan): parte el mundo o quita plataformas de entorno/trampolines.json`); return; }
    const id = t.id === undefined ? `p${i + 1}` : String(t.id);
    if (!/^[A-Za-z0-9_-]{1,16}$/.test(id)) { problemas.push(`plataformas[${i}].id: «${cortar(id, 20)}» no vale (1–16 letras, cifras, - o _)`); return; }
    if (vistos.has(id)) { problemas.push(`plataformas[${i}].id: «${id}» está repetido`); return; }
    const empuje = t.empuje === undefined ? 0 : num(t.empuje), ddx = t.dx === undefined ? 0 : num(t.dx), ddz = t.dz === undefined ? 0 : num(t.dz);
    if (empuje === null || empuje < 0 || empuje > EMPUJE_MAX_M_S) { problemas.push(`plataformas[${i}].empuje: de 0 a ${EMPUJE_MAX_M_S} m/s (la fuerza del empuje de lado)`); return; }
    if (ddx === null || ddz === null || Math.abs(ddx) > 1e6 || Math.abs(ddz) > 1e6) { problemas.push(`plataformas[${i}].dx/dz: la dirección del empuje, dos números (por ejemplo dx 1, dz 0 = hacia +x)`); return; }
    const largo = Math.hypot(ddx, ddz);
    if (empuje > 0 && !(largo > 0)) { problemas.push(`plataformas[${i}]: con empuje hace falta una dirección (dx, dz) distinta de 0,0`); return; }
    if (t.losa !== undefined && typeof t.losa !== "boolean") { problemas.push(`plataformas[${i}].losa: true o false (false = no se dibuja la losa generada; el mundo ya pone su propio modelo)`); return; }
    const altura = t.altura === undefined ? (empuje > 0 ? 0 : ALTURA_DEFECTO_M) : num(t.altura), radio = t.radio === undefined ? RADIO_DEFECTO_M : num(t.radio), y = t.y === undefined ? 0 : num(t.y);
    if (altura === null || altura > ALTURA_MAX_M || (altura < ALTURA_MIN_M && !(altura === 0 && empuje > 0))) { problemas.push(`plataformas[${i}].altura: de ${ALTURA_MIN_M} a ${ALTURA_MAX_M} metros (la altura a la que te lanza; 0 solo si hay empuje de lado)`); return; }
    if (radio === null || radio < RADIO_MIN_M || radio > RADIO_MAX_M) { problemas.push(`plataformas[${i}].radio: de ${RADIO_MIN_M} a ${RADIO_MAX_M} metros`); return; }
    if (y === null || y < -100 || y > 500) { problemas.push(`plataformas[${i}].y: la altura de su superficie en metros (entre -100 y 500)`); return; }
    vistos.add(id);
    lista.push({ id, x, y, z, radio, altura, ...(empuje > 0 ? { empuje: redondear(empuje, 10), dx: redondear(ddx / largo, 1000), dz: redondear(ddz / largo, 1000) } : {}), ...(t.losa === false ? { losa: false } : {}), etiqueta: cortar(typeof t.etiqueta === "string" && t.etiqueta.trim() ? t.etiqueta : empuje > 0 ? `Plataforma de impulso ${lista.length + 1}` : `Plataforma de salto ${lista.length + 1}`, 60) });
  });
  return { valor: { activa: o.activa !== false, plataformas: lista }, problemas };
}

const enMundo: WorldPart = {
  files: ["trampolines.json"],
  load: (w) => {
    const leido = leerTrampolines(w.read("trampolines.json"));
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] trampolines.json: ${pr}`);
    return crearTrampolin(leido?.valor ?? null, w.io);
  },
};
export const crearTrampolin = (opts: Opciones | null = null, io?: EntornoMundo) => serverPart(trampolin, (api: ServerApi) => {
  // a world without trampolines.json has none (off, cost 0); with it, the pads are on unless it says `activa: false`. Without a folder to
  // write, what the switch changed lives in the server's store, so it survives a restart
  const guardado = io?.escribir ? undefined : api.store.get("estado") as Partial<Opciones> | undefined;
  let encendido = guardado?.activa ?? (opts !== null && opts.activa !== false);
  let pads: Plataforma[] = guardado?.plataformas ?? opts?.plataformas ?? [];
  const guardar = (cambios: Record<string, unknown>): string => {
    const r = guardarEnMundo(io, FICHERO, ESQUEMA, cambios, api.log);
    if (r === "sin carpeta") { api.store.set("estado", { activa: encendido, plataformas: pads, ...cambios }); return ""; }
    return r;
  };
  const poner = (p: Plataforma) => { api.state.set(p.id, { nombre: p.etiqueta, x: p.x, y: p.y, z: p.z, radio: p.radio, altura: p.altura, empuje: p.empuje ?? 0, dx: p.dx ?? 0, dz: p.dz ?? 0, losa: p.losa !== false }, { at: { x: p.x, z: p.z } }); };
  const montar = () => { for (const p of pads) if (!api.state.get(p.id)) poner(p); };
  const desmontar = () => { for (const k of api.state.keys()) api.state.delete(k); };

  const avisados = new Map<number, number>(); // person -> the tick the notice was last said
  /** The simulation threw `e` from pad `p` (the body is already rising): tell them and whoever is near, at most once per AVISA_TICKS per person. */
  const avisar = (e: number, p: Plataforma, t: number) => {
    const ult = avisados.get(e);
    if (ult !== undefined && t - ult < AVISA_TICKS) return;
    avisados.set(e, t);
    if ((p.empuje ?? 0) > 0) api.emit("impulsado", { altura: p.altura, empuje: p.empuje }, { to: e });
    else api.emit("lanzado", { altura: p.altura }, { to: e });
    api.emit("lanza", { quien: e, cosa: p.id, altura: p.altura, empuje: p.empuje ?? 0 }, { near: e, radius: VER_M, except: [e] });
    api.log(`[trampolin] ${api.nombreDe(e)} lanzado a ${p.altura} m${(p.empuje ?? 0) > 0 ? `, empuje ${p.empuje} m/s hacia (${p.dx}, ${p.dz})` : ""} (${p.id})`);
  };

  /** The switch (Features window): who directs or rules turns the pads on or off for the whole world. */
  const encender = (e: number, activa: boolean) => {
    if (!puedeInterruptor(api, e)) return api.rechazar(e, NO_PUEDE);
    if (activa === encendido) return api.rechazar(e, activa ? "Las plataformas de salto ya están encendidas." : "Las plataformas de salto ya están apagadas.");
    if (activa) {
      let nuevas = pads;
      if (!nuevas.length) { // first time, no pads defined: one beside who turns it on (2 m to their east), kept in trampolines.json
        const p = api.position(e);
        if (!p) return;
        nuevas = [{ id: "p1", x: redondear(p.x + 2), y: redondear(p.y), z: redondear(p.z), radio: RADIO_DEFECTO_M, altura: ALTURA_DEFECTO_M, etiqueta: "Plataforma de salto 1" }];
      }
      const fallo = guardar({ activa: true, plataformas: nuevas });
      if (fallo) return api.rechazar(e, fallo);
      pads = nuevas; encendido = true; montar();
      api.log(`[trampolin] ${api.nombreDe(e)} enciende las plataformas de salto: ${pads.length}`);
    } else {
      const fallo = guardar({ activa: false });
      if (fallo) return api.rechazar(e, fallo);
      encendido = false; avisados.clear(); desmontar();
      api.log(`[trampolin] ${api.nombreDe(e)} apaga las plataformas de salto (se guardan)`);
    }
    api.emit("encendido", { activa: encendido }, "all");
  };
  api.on("encender", conDeshacer(api, "trampolin", () => encendido, (e, m) => encender(e, m.activa === true)));
  vigilarPermiso(api);
  api.onJoin((e) => { api.emit("encendido", { activa: encendido }, { to: e }); });
  api.onLeave((e) => { avisados.delete(e); });

  api.onTick((t) => {
    if (!encendido || !pads.length) return; // zero cost with the pieces off
    for (const l of api.lanzamientos()) { // what the simulation did in its last step
      const p = pads.find((x) => x.id === l.pad);
      if (p) avisar(l.entity, p, t);
    }
    if (avisados.size > 64) for (const [e, u] of avisados) if (t - u > AVISA_TICKS * 4) avisados.delete(e); // the map stays as small as the people who bounce
  });

  if (encendido) { montar(); api.log(`trampolin: ${pads.length} plataforma(s) de salto`); }
}, enMundo);

export default crearTrampolin();
