// jetpack — server part (v2). `coger` (a pack of the world, within reach, norms accepted) hands a relic of class «jetpack» to the inventory
// (`otorga`, one per person); the inventory says when it is carried (`portado`) and then the server puts it on: the grant to fly
// (`api.concederVuelo` then `api.ordenar({ volar })`: a recorded order, so a world with no packs steps exactly as before and its
// fingerprint stays) and a worn entry `w<entity>` everyone draws the pack and the flying pose from. Taking it off (inventory, button,
// /quitar, switching the piece off) is at once on the ground and GENTLE in the air: the person keeps the flight, the page holds «descend»
// (`baja`), and the pack comes off when the simulation says they stand (`api.enSuelo`) or after ATERRIZAR_MAX_S. The flight itself is the
// one of features/vuelo: this piece only grants and takes back. Nothing is decided by a page; every change is written to the world's log.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { NO_PUEDE, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer, textoApagada, verbosDe } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { jetpack, COGER_M, LIBRE, SITIOS_MAX, CLASE, NOMBRE, ATERRIZAR_MAX_S } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { cortar, num, plano } from "../valores.ts";

export type Sitio = { id: string; x: number; z: number; y: number; etiqueta: string };
export type Opciones = { sitios?: Sitio[]; activa?: boolean };
export const FICHERO = "jetpacks.json", ESQUEMA = "numinia-engine/jetpacks@1";
/** Said to someone who asks to fly with no pack on. */
export const SIN_MOCHILA = "Sin la mochila puesta no se vuela: acércate a una y pulsa «E» para cogerla, y llévala desde el Inventario.";
const CERCA_M = 30;

/** `entorno/jetpacks.json` (numinia-engine/jetpacks@1): { activa?, sitios: [{ id?, x, y?, z, etiqueta? }] }. Each wrong site is left out with its reason. */
export function leerJetpacks(crudo: unknown): { valor: Opciones; problemas: string[] } | null {
  if (crudo === undefined || crudo === null) return null;
  const o = (typeof crudo === "object" ? crudo : {}) as Record<string, unknown>, problemas: string[] = [];
  if (typeof crudo !== "object" || Array.isArray(crudo)) problemas.push("jetpacks.json debe ser un objeto { activa, sitios }");
  if (o.sitios !== undefined && !Array.isArray(o.sitios)) problemas.push("sitios: debe ser una lista de { id, x, y, z, etiqueta }");
  const sitios: Sitio[] = [], vistos = new Set<string>();
  let sobran = 0;
  (Array.isArray(o.sitios) ? o.sitios : []).forEach((s, i) => {
    const t = (s ?? {}) as Record<string, unknown>, x = num(t.x), z = num(t.z);
    if (x === null || z === null) { problemas.push(`sitios[${i}]: x y z en metros`); return; }
    if (sitios.length >= SITIOS_MAX) { if (!sobran++) problemas.push(`sitios: como mucho ${SITIOS_MAX} (los demás no se usan)`); return; }
    const id = t.id === undefined ? `m${i + 1}` : String(t.id);
    if (!/^[A-Za-z0-9_-]{1,16}$/.test(id)) { problemas.push(`sitios[${i}]: id «${cortar(id, 20)}» no vale (1–16 letras, cifras, - o _)`); return; }
    if (vistos.has(id)) { problemas.push(`sitios[${i}]: el id «${id}» está repetido`); return; }
    vistos.add(id);
    const y = num(t.y);
    sitios.push({ id, x, z, y: y === null ? 0 : Math.max(-100, Math.min(500, y)), etiqueta: cortar(typeof t.etiqueta === "string" && t.etiqueta.trim() ? t.etiqueta : `Mochila ${sitios.length + 1}`, 60) });
  });
  return { valor: { activa: o.activa !== false, sitios }, problemas };
}

const enMundo: WorldPart = {
  files: ["jetpacks.json"],
  load: (w) => {
    const leido = leerJetpacks(w.read("jetpacks.json"));
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] jetpacks.json: ${pr}`);
    return crearJetpack(leido?.valor ?? null, w.io, w.language);
  },
};
export const crearJetpack = (opts: Opciones | null = null, io?: EntornoMundo, /** the world's language */ idioma?: string) => serverPart(jetpack, (api: ServerApi) => {
  // a world without jetpacks.json has none (off, cost 0); with it, the packs are on unless it says `activa: false`
  const guardado = io?.escribir ? undefined : api.store.get("estado") as Partial<Opciones> | undefined;
  let encendido = guardado?.activa ?? (opts !== null && opts.activa !== false);
  let sitios: Sitio[] = guardado?.sitios ?? opts?.sitios ?? [];
  const guardar = (cambios: Record<string, unknown>): string => {
    const r = guardarEnMundo(io, FICHERO, ESQUEMA, cambios, api.log);
    if (r === "sin carpeta") { api.store.set("estado", { activa: encendido, sitios, ...cambios }); return ""; }
    return r;
  };
  /** Who wears the pack now (entity) and how: `baja` = it is coming off in the air (they glide down), `desde` = the tick that started it. */
  const lleva = new Map<number, { baja: boolean; desde: number }>();
  let tic = 0;
  const llave = (e: number) => `w${e}`;
  const sitioDe = (k: string) => sitios.find((s) => s.id === k);
  const decirApagada = (e: number) => api.rechazar(e, textoApagada(idioma, "jetpack"));
  const verbo = verbosDe(api, () => encendido, decirApagada);
  const base = (s: Sitio): Msg => ({ nombre: s.etiqueta, x: s.x, y: s.y, z: s.z, radio: COGER_M, portador: LIBRE, quien: "", vuela: false, baja: false, oculto: false });
  const montar = () => { for (const s of sitios) if (!api.state.get(s.id)) api.state.set(s.id, base(s), { at: { x: s.x, z: s.z } }); };
  const desmontar = () => { for (const k of api.state.keys()) api.state.delete(k); };
  const decir = (e: number, k: string, que: "puesta" | "quitada" | "cogida" | "bajando", texto: string) => {
    const s = sitioDe(k), p = api.position(e);
    api.emit("cambio", { quien: e, cosa: k, nombre: s?.etiqueta ?? NOMBRE, que, texto: cortar(texto, 120) }, { near: p ? { x: p.x, z: p.z } : { x: s?.x ?? 0, z: s?.z ?? 0 }, radius: CERCA_M });
  };
  /** The worn entry of one person (global, no card: `oculto`); everyone draws the pack and the flying pose from it. */
  const publicar = (e: number, vuela: boolean, baja: boolean) => {
    api.state.set(llave(e), { nombre: NOMBRE, x: 0, y: 0, z: 0, radio: 0, portador: e, quien: api.nombreDe(e), vuela, baja, oculto: true });
  };

  /** The pack comes off now: flight permission back, back on its feet (unless they already left), the worn entry gone. `aviso` = tell the inventory it is no longer carried. */
  const soltar = (e: number, salio: boolean, motivo: string, aviso = true) => {
    if (!lleva.has(e)) return;
    lleva.delete(e);
    api.concederVuelo(e, false);
    if (!salio) api.ordenar(e, { volar: false });
    api.state.delete(llave(e));
    api.log(`[jetpack] ${api.nombreDe(e)} ${motivo}`);
    if (aviso && !salio) api.emit("guardada", { quien: e, clase: CLASE }, "server");
    if (!salio) decir(e, CLASE, "quitada", `${api.nombreDe(e)} se quita la mochila.`);
  };
  /** Put it on (the inventory says it is carried): the grant to fly, the worn entry. */
  const vestir = (e: number) => {
    if (!encendido) return;
    const ya = lleva.get(e);
    if (ya) { if (ya.baja) { ya.baja = false; publicar(e, true, false); } return; } // carried again while it was coming off: it stays on
    if (api.leyendoNormas(e)) return api.rechazar(e, "Primero acepta las normas del mundo.");
    lleva.set(e, { baja: false, desde: tic });
    api.concederVuelo(e, true);
    publicar(e, false, false);
    api.log(`[jetpack] ${api.nombreDe(e)} se pone la mochila`);
    decir(e, CLASE, "puesta", `${api.nombreDe(e)} se pone la mochila: ya puede volar sin límite (Espacio sube, Ctrl baja).`);
  };
  /** Take it off. On the ground: at once. In the air: you keep the flight and come down gently (the page holds «descend»; `baja`), and it comes off when you touch the ground. */
  const quitarse = (e: number, aviso = true) => {
    if (!encendido) return;
    const w = lleva.get(e);
    if (!w) return;
    if (api.enSuelo(e)) { soltar(e, false, "se quita la mochila", aviso); return; }
    if (w.baja) return;
    w.baja = true; w.desde = tic;
    publicar(e, true, true);
    if (aviso) api.emit("guardada", { quien: e, clase: CLASE }, "server"); // the inventory shows it put away at once; the flight lasts until the ground
    decir(e, CLASE, "bajando", `${api.nombreDe(e)} se quita la mochila en el aire y baja despacio.`);
  };
  /** The world's pack, taken to the inventory. The inventory keeps one per person (`unico`) and says so if you already have it. */
  const coger = (e: number, k: string) => {
    const s = sitioDe(k), v = api.state.get(k);
    if (!s || !v) return api.rechazar(e, `No hay ninguna mochila «${cortar(k, 16)}».`);
    if (!api.within(e, k)) return api.rechazar(e, `Acércate a ${s.etiqueta} para cogerla.`);
    if (api.leyendoNormas(e)) return api.rechazar(e, "Primero acepta las normas del mundo.");
    api.log(`[jetpack] ${api.nombreDe(e)} coge la mochila (${k})`);
    api.emit("otorga", { quien: e, tipo: "reliquia", clase: CLASE, nombre: NOMBRE, unico: true }, "server");
    decir(e, k, "cogida", `${api.nombreDe(e)} coge una mochila jetpack.`);
  };
  /** Take off / land with the pack on. The permission is the instance's grant: no pack, no grant, `ordenar` says no. */
  const despegar = (e: number, activa: boolean) => {
    const w = lleva.get(e);
    if (!w && activa) return api.rechazar(e, SIN_MOCHILA);
    if (w?.baja && activa) return api.rechazar(e, "Te estás quitando la mochila: aterriza primero.");
    if (!api.ordenar(e, { volar: activa })) return api.rechazar(e, activa ? "Ahora no puedes despegar." : "Ahora no puedes aterrizar.");
    if (w) publicar(e, activa, w.baja);
  };

  /** The switch (Features window): who directs or rules turns the packs on or off for the whole world. */
  const encender = (e: number, activa: boolean) => {
    if (!puedeInterruptor(api, e)) return api.rechazar(e, NO_PUEDE);
    if (activa === encendido) return api.rechazar(e, activa ? "Las mochilas ya están encendidas." : "Las mochilas ya están apagadas.");
    if (activa) {
      let nuevos = sitios;
      if (!nuevos.length) { // first time, no places defined: beside who turns it on (1.5 m to their east), kept in jetpacks.json
        const p = api.position(e);
        if (!p) return;
        nuevos = [{ id: "m1", x: Math.round((p.x + 1.5) * 100) / 100, z: Math.round(p.z * 100) / 100, y: Math.round(p.y * 100) / 100, etiqueta: "Mochila 1" }];
      }
      const fallo = guardar({ activa: true, sitios: nuevos });
      if (fallo) return api.rechazar(e, fallo);
      sitios = nuevos; encendido = true; montar();
      api.log(`[jetpack] ${api.nombreDe(e)} enciende las mochilas: ${sitios.length} sitio(s)`);
    } else {
      const fallo = guardar({ activa: false });
      if (fallo) return api.rechazar(e, fallo);
      for (const p of [...lleva.keys()]) soltar(p, false, "se quita la mochila (se apagan las mochilas)");
      encendido = false;
      desmontar();
      api.log(`[jetpack] ${api.nombreDe(e)} apaga las mochilas (los sitios se guardan)`);
    }
  };
  api.on("encender", conDeshacer(api, "jetpack", () => encendido, (e, m) => encender(e, m.activa === true)));
  vigilarPermiso(api);
  verbo("coger", (e, m) => coger(e, String(m.cosa ?? "")));
  // «put it on» from a bar slot or an agent: the inventory carries it (the same «Carry»), says `portado`, and `vestir` does the rest
  verbo("equipar", (e) => {
    if (lleva.has(e)) return api.rechazar(e, "Ya llevas la mochila puesta.");
    if (api.leyendoNormas(e)) return api.rechazar(e, "Primero acepta las normas del mundo.");
    api.emit("llevar", { quien: e, clase: CLASE, nombre: NOMBRE }, "server");
  });
  verbo("quitarse", (e) => { if (!lleva.has(e)) return api.rechazar(e, "No llevas ninguna mochila."); quitarse(e); });
  verbo("despegar", (e, m) => despegar(e, m.activa !== false));

  // the inventory says what each person carries (a relic of class «jetpack»): carried = worn, put away = off (gently, in the air)
  api.listen("inventario", "portado", (m) => {
    if (m.clase !== CLASE) return;
    const e = Number(m.quien);
    if (!Number.isInteger(e) || !api.players().includes(e)) return;
    if (m.portado === true) vestir(e); else quitarse(e, false);
  });
  // a landing in progress ends on the ground (or after ATERRIZAR_MAX_S for a visitor that never descends: it falls like anyone)
  api.onTick(() => {
    tic++;
    for (const [e, w] of lleva) {
      if (!w.baja) continue;
      if (api.enSuelo(e)) soltar(e, false, "aterriza y se quita la mochila", false);
      else if (tic - w.desde > ATERRIZAR_MAX_S * 20) soltar(e, false, "se quita la mochila (no bajó a tiempo)", false);
    }
  });

  if (encendido) { montar(); api.log(`jetpack: ${sitios.length} mochila(s)`); }

  // leaving: the grant goes (the instance forgets it too); the inventory keeps it carried, so it goes on again on return
  api.onLeave((e) => { soltar(e, true, "se desconecta"); });
  // the chat (any device with a keyboard, VR included): /quitar
  api.listen("chat", "orden", (m) => {
    const palabra = plano(String(m.texto ?? "").trim().split(/\s+/)[0] ?? ""), e = Number(m.quien);
    if (palabra !== "quitar" && palabra !== "quitarse") return false;
    if (!encendido) { decirApagada(e); return true; }
    if (!lleva.has(e)) { api.rechazar(e, "No llevas ninguna mochila."); return true; }
    quitarse(e);
    return true;
  });
}, enMundo);

export default crearJetpack();
