// capsulas — server part (CAP1). Every person carries a box of capsules; a capsule holds a whole activity (a fishing pond, a darts board).
// The server decides EVERY throw, with no say from the page beyond «this kind, facing this way»: the spot is 5 m ahead of the person's own
// authoritative position, on the ground, and it must pass the same rules a builder's `colocar` does (features/colocar.ts `validarSitio`: inside
// the world, nobody on top, 6 m from any other activity, flat ground) plus water and objects. The kit is a TEMPORARY site of the piece that owns
// the activity (pesca, dardos: the `ganchos` they registered): never saved, folded on pickup, when its owner leaves, when the capsules or its
// piece go off. One capsule out per person, a short cooldown, a ceiling per world. A world without capsulas.json has them off (cost 0: no
// per-tick work, no state); the Features switch writes the file. Nothing a page says moves anyone or puts anything where the server did not.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { NIVEL_AGUA } from "../../packages/relieve/src/relieve.ts";
import { NO_PUEDE, decirPermiso, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { PREFIJO_CAPSULA, delanteDe, validarSitio } from "../colocar.ts";
import type { Otro } from "../colocar.ts";
import { sueloDe } from "../suelo-mundo.ts"; // the ground as the simulation reads it (the espacio base, the nature, or flat): one piece of maths, not two
import { AGUA_MARGEN_M, CAPSULAS_MAX, DISTANCIA_LANZAR_M, ENFRIA_TICKS, OBJETO_MIN_M, POR_PERSONA_MAX, VER_M, capsulas } from "./feature.ts";
import type { Ganchos } from "../ganchos-capsulas.ts";
import { IDIOMA_CAPSULAS, textoCapsula } from "./textos.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { capsulasPuestas, ganchosDelMundo } from "../ganchos-capsulas.ts";
import { cortar } from "../valores.ts";

export type Opciones = { activa?: boolean; /** how many capsules one person may have out at once, 1…POR_PERSONA_MAX (default 1) */ porPersona?: number };
export const FICHERO = "capsulas.json", ESQUEMA = "numinia-engine/capsulas@1";
/** The ticks between two looks at the capsules out, to fold one whose activity is gone (its piece switched off): 1 s at 20 Hz. */
const BARRIDO_TICKS = 20;

/** `entorno/capsulas.json` (numinia-engine/capsulas@1): { activa?: boolean, porPersona?: 1…3 }. ON only with `activa: true` (a file with no `activa` is off). `porPersona` = how many capsules one person may have out at once (default 1; CAP2). No file = off (null). */
export function leerCapsulas(crudo: unknown): { valor: Opciones; problemas: string[] } | null {
  if (crudo === undefined || crudo === null) return null;
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor: { activa: false }, problemas: ["capsulas.json debe ser un objeto { activa }"] };
  const o = crudo as Record<string, unknown>, problemas: string[] = [];
  if (o.activa !== undefined && typeof o.activa !== "boolean") problemas.push("activa: debe ser true o false");
  const p = o.porPersona, bien = typeof p === "number" && Number.isInteger(p) && p >= 1 && p <= POR_PERSONA_MAX;
  if (p !== undefined && !bien) problemas.push(`porPersona: debe ser un entero de 1 a ${POR_PERSONA_MAX} (se usa 1)`);
  return { valor: { activa: capsulasPuestas(o), ...(bien ? { porPersona: p as number } : {}) }, problemas };
}

type Fuera = { id: string; tipo: string; x: number; y: number; z: number };
/** Is (x, z) within OBJETO_MIN_M of a builder's object? A solid one counts by its whole box (a house is not its centre point); the others by their centre. Pure. */
export function cercaDeObjeto(v: Readonly<Record<string, unknown>>, x: number, z: number): boolean {
  const x0 = Number(v.bx0), x1 = Number(v.bx1), z0 = Number(v.bz0), z1 = Number(v.bz1);
  if (v.solido === true && x1 > x0 && z1 > z0) return x >= x0 - OBJETO_MIN_M && x <= x1 + OBJETO_MIN_M && z >= z0 - OBJETO_MIN_M && z <= z1 + OBJETO_MIN_M;
  const dx = Number(v.x) - x, dz = Number(v.z) - z;
  return Number.isFinite(dx) && Number.isFinite(dz) && Math.hypot(dx, dz) < OBJETO_MIN_M;
}
const r2 = (v: number): number => Math.round(v * 100) / 100;
/** The ground as the simulation reads it (`base` = the espacio base's state, `nat` = the nature's) and whether (x, z) or a margin around it is water. Only the
 * nature's own relief has a pond (the espacio base has none, and a nature with `estanque: false` neither). Pure. */
export function fondoDe(base: Msg | undefined, nat: Msg | undefined): { altura: (x: number, z: number) => number; agua: (x: number, z: number) => boolean } {
  const s = sueloDe(base, nat), conAgua = !(base && base.activa !== false) && !!nat && nat.activa !== false && nat.estanque !== false;
  const mojado = (x: number, z: number) => conAgua && s.altura(x, z) < NIVEL_AGUA + 0.05;
  return { altura: s.altura, agua: (x, z) => [[0, 0], [AGUA_MARGEN_M, 0], [-AGUA_MARGEN_M, 0], [0, AGUA_MARGEN_M], [0, -AGUA_MARGEN_M]].some(([dx, dz]) => mojado(x + dx, z + dz)) };
}
const lim = (v: number): number => Math.max(-2000, Math.min(2000, Number.isFinite(v) ? v : 0));

const enMundo: WorldPart = {
  files: ["capsulas.json"],
  load: (w) => {
    const leido = leerCapsulas(w.read("capsulas.json"));
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] capsulas.json: ${pr}`);
    return crearCapsulas({ activa: leido?.valor.activa, porPersona: leido?.valor.porPersona, ganchos: ganchosDelMundo(w), io: w.io, idioma: w.language });
  },
};
export const crearCapsulas = (opts: { activa?: boolean; porPersona?: number; ganchos?: Ganchos; io?: EntornoMundo; /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string } = {}) => serverPart(capsulas, (api: ServerApi) => {
  const { ganchos, io } = opts, idioma = opts.idioma ?? IDIOMA_CAPSULAS;
  const tx = (clave: string, vars?: Record<string, string | number>) => textoCapsula(idioma, clave, vars);
  // without a folder to write, what the switch changed lives in the server's store, so it survives a restart
  const guardado = io?.escribir ? undefined : api.store.get("estado") as Opciones | undefined;
  let encendido = guardado?.activa ?? opts.activa === true;
  const porPersona = Math.max(1, Math.min(POR_PERSONA_MAX, Math.floor(opts.porPersona ?? 1) || 1));
  const afuera = new Map<number, Fuera[]>(); // person → the capsules they have out, in the order they threw them
  const suyas = (e: number): Fuera[] => afuera.get(e) ?? [];
  const total = (): number => { let n = 0; for (const l of afuera.values()) n += l.length; return n; };
  const ultimo = new Map<number, number>(); // person → the tick of their last throw
  let ultimaCaja = ""; // the kinds the box last offered everybody

  const rechazar = (e: number, motivo: string, interruptor = false) => { api.emit("rechazado", { motivo: cortar(motivo, 160), interruptor }, { to: e }); };
  const libres = (): string[] => (encendido ? (ganchos?.tipos() ?? []).filter((t) => ganchos!.kit(t)?.disponible()) : []); // off = an empty box (the page hides its panel)
  // `fuera` / `id` = the last one thrown (what a page of one capsule reads); `afuera` = all of them, «id:tipo,id:tipo»
  const caja = (e: number) => { const l = suyas(e), c = l[l.length - 1]; api.emit("caja", { tipos: libres().join(","), fuera: c?.tipo ?? "", id: c?.id ?? "", afuera: l.map((x) => `${x.id}:${x.tipo}`).join(","), max: porPersona }, { to: e }); };

  /** The ground as the simulation reads it, and whether (x, z) or its margin is water (only the nature's own relief has a pond). */
  const fondo = () => fondoDe(api.estadoDe("espacio-base").get("mundo"), api.estadoDe("naturaleza").get("mundo"));

  /** Fold the capsule `c` of `dueno`: end whatever runs on it (the piece does), take its site and its card away, tell them and whoever is near. */
  const plegarUna = (dueno: number, c: Fuera, motivo: "recoger" | "salida" | "apagada" | "director") => {
    const resto = suyas(dueno).filter((x) => x !== c);
    if (resto.length) afuera.set(dueno, resto); else afuera.delete(dueno);
    ganchos?.kit(c.tipo)?.plegar(c.id); // BEFORE its own card goes: the cast or the match on it still finds its site
    api.state.delete(c.id);
    const nombre = api.nombreDe(dueno);
    if (motivo !== "salida") { api.emit("plegada", { id: c.id, tipo: c.tipo, x: c.x, y: c.y, z: c.z, motivo, texto: tx(`plegada_${motivo}`) }, { to: dueno }); caja(dueno); }
    api.emit("pliega", { id: c.id, tipo: c.tipo, x: c.x, y: c.y, z: c.z, nombre, texto: tx("pliega_otro", { nombre }) }, { near: { x: c.x, z: c.z }, radius: VER_M, except: [dueno] });
    api.log(`[capsulas] ${nombre} pliega su cápsula de ${c.tipo} (${motivo})`);
  };
  /** Fold every capsule `dueno` has out. */
  const plegarDe = (dueno: number, motivo: "recoger" | "salida" | "apagada" | "director") => { for (const c of [...suyas(dueno)]) plegarUna(dueno, c, motivo); };

  const lanzar = (e: number, m: Msg) => {
    if (!encendido) return rechazar(e, tx("apagadas"));
    const tipo = String(m.tipo ?? ""), kit = ganchos?.kit(tipo);
    if (!kit) return rechazar(e, tx(tipo === "estanque" || tipo === "diana" ? `sin_${tipo}` : "sin_tipo"));
    if (!kit.disponible()) return rechazar(e, tx(`sin_${tipo}`));
    const yo = api.position(e);
    if (!yo) return rechazar(e, tx("no_punto"));
    for (const c of [...suyas(e)]) if (!ganchos?.kit(c.tipo)?.existe(c.id)) plegarUna(e, c, "apagada"); // its activity is gone (the piece went off): it is back in the box
    const ya = suyas(e);
    if (ya.length >= porPersona) return rechazar(e, porPersona === 1 ? tx("ya_tienes", { tipo: tx(`tipo_${ya[0].tipo}`) }) : tx("ya_tienes_n", { max: porPersona })); // the kind's name in the WORLD's language, never its id
    const t = api.tick(), u = ultimo.get(e);
    if (u !== undefined && t - u < ENFRIA_TICKS) return rechazar(e, tx("enfria"));
    if (total() >= CAPSULAS_MAX) return rechazar(e, tx("demasiadas", { max: CAPSULAS_MAX }));
    // the spot: DISTANCIA_LANZAR_M ahead of the person's own position, facing the way they say (a lie only changes where THEY throw)
    const d = delanteDe(yo, Number(m.mira) || 0, DISTANCIA_LANZAR_M), suelo = fondo();
    const otros: Otro[] = [];
    for (const f of ["dardos", "pesca"]) { const est = api.estadoDe(f); for (const k of est.keys()) { const v = est.get(k); if (v && Number.isFinite(Number(v.x)) && Number.isFinite(Number(v.z))) otros.push({ id: k, x: Number(v.x), z: Number(v.z) }); } }
    const personas = api.players().flatMap((q) => { const p = api.position(q); return p ? [{ x: p.x, z: p.z }] : []; });
    const r = validarSitio(d.x, d.z, { personas, otros, alturaSuelo: suelo.altura });
    if (!r.ok) return rechazar(e, tx(`no_${r.motivo}`));
    if (suelo.agua(r.x, r.z)) return rechazar(e, tx("agua"));
    const objetos = api.estadoDe("objetos");
    for (const k of objetos.keys()) { const v = objetos.get(k); if (v && cercaDeObjeto(v, r.x, r.z)) return rechazar(e, tx("objeto")); }
    const y = r2(suelo.altura(r.x, r.z)), id = [`${PREFIJO_CAPSULA}${e}`, `${PREFIJO_CAPSULA}${e}-1`, `${PREFIJO_CAPSULA}${e}-2`].find((k) => !ya.some((c) => c.id === k)) ?? `${PREFIJO_CAPSULA}${e}`;
    const hecho = kit.desplegar({ id, x: r.x, y, z: r.z, rumbo: d.rumbo });
    if (!hecho.ok) return rechazar(e, tx("fallo_kit", { texto: hecho.texto }));
    const nombre = api.nombreDe(e);
    if (!api.state.set(id, { dueno: nombre, tipo, x: r.x, y, z: r.z }, { at: { x: r.x, z: r.z } })) { kit.plegar(id); return rechazar(e, tx("fallo_kit", { texto: tipo })); }
    afuera.set(e, [...ya, { id, tipo, x: r.x, y, z: r.z }]); ultimo.set(e, t);
    const base = { id, tipo, ox: r2(lim(yo.x)), oz: r2(lim(yo.z)), x: r.x, y, z: r.z };
    api.emit("desplegada", { ...base, texto: tx(`lanza_${tipo}`) }, { to: e });
    api.emit("lanza", { ...base, quien: e, nombre, texto: tx("lanza_otro", { nombre, cosa: tx(`cosa_${tipo}`) }) }, { near: { x: r.x, z: r.z }, radius: VER_M, except: [e] });
    caja(e);
    api.log(`[capsulas] ${nombre} lanza una cápsula de ${tipo} a (${r.x}, ${r.z})`);
  };

  const recoger = (e: number, m: Msg) => {
    const id0 = String(m.id ?? ""), propias = suyas(e);
    let dueno = e, c: Fuera | undefined = id0 ? propias.find((x) => x.id === id0) : propias[propias.length - 1]; // no id = the last one thrown
    if (!c && id0) { // somebody else's: only who directs here or rules may fold it
      if (!puedeInterruptor(api, e)) return rechazar(e, tx("no_tuya"));
      for (const [q, l] of afuera) { const x = l.find((k) => k.id === id0); if (x) { dueno = q; c = x; } }
      if (!c) return rechazar(e, tx("no_hay", { id: id0.slice(0, 16) }));
    }
    if (!c) return rechazar(e, tx("nada_fuera"));
    if (dueno === e && ganchos?.kit(c.tipo)?.ocupada(c.id)) return rechazar(e, tx("en_uso")); // who directs may fold a busy one: the piece ends what runs on it
    plegarUna(dueno, c, dueno === e ? "recoger" : "director");
  };

  /** «Pick up all»: every capsule THIS person has out (never somebody else's), back in the box. One somebody is using stays (it says so) until they finish. */
  const recogerTodas = (e: number) => {
    const l = [...suyas(e)];
    if (!l.length) return rechazar(e, tx("nada_fuera"));
    const libres_ = l.filter((c) => !ganchos?.kit(c.tipo)?.ocupada(c.id));
    for (const c of libres_) plegarUna(e, c, "recoger");
    if (libres_.length < l.length) rechazar(e, tx("en_uso"));
  };

  /** The switch (Features window): who directs or rules turns the capsules on or off for the whole world; off folds every capsule out. */
  const encender = (e: number, activa: boolean) => {
    if (!puedeInterruptor(api, e)) return rechazar(e, NO_PUEDE, true);
    if (activa === encendido) return rechazar(e, tx(activa ? "ya_encendidas" : "ya_apagadas"), true);
    const fallo = guardarEnMundo(io, FICHERO, ESQUEMA, { activa }, api.log);
    if (fallo === "sin carpeta") api.store.set("estado", { activa }); else if (fallo) return rechazar(e, fallo, true);
    encendido = activa;
    if (!activa) { for (const q of [...afuera.keys()]) plegarDe(q, "apagada"); ultimo.clear(); }
    api.emit("encendido", { activa: encendido }, "all");
    for (const q of api.players()) caja(q);
    api.log(`[capsulas] ${api.nombreDe(e)} ${activa ? "enciende" : "apaga"} las cápsulas`);
  };

  api.on("lanzar", lanzar);
  api.on("recoger", recoger);
  api.on("recogerTodas", (e) => recogerTodas(e));
  // a page that loaded late (its Entorno row and its panel are lazy chunks: what the join told went by before they listened) or an AI asks what the world says:
  // whether the capsules are on, whether this person may flip them and, while on, the box
  api.on("caja", (e) => { api.emit("encendido", { activa: encendido }, { to: e }); decirPermiso(api, e); if (encendido) caja(e); });
  api.on("encender", conDeshacer(api, "capsulas", () => encendido, (e, m) => encender(e, m.activa === true)));
  vigilarPermiso(api);
  api.onJoin((e) => { api.emit("encendido", { activa: encendido }, { to: e }); if (encendido) caja(e); });
  api.onLeave((e) => { plegarDe(e, "salida"); ultimo.delete(e); });
  api.onTick((t) => { // off = nothing to do (cost 0); on, one look a second: fold a capsule whose activity is gone, tell everybody when the box's kinds change
    if (!encendido || t % BARRIDO_TICKS !== 0) return;
    for (const [e, l] of [...afuera]) for (const c of [...l]) { const k = ganchos?.kit(c.tipo); if (!k || !k.existe(c.id) || !k.disponible()) plegarUna(e, c, "apagada"); }
    const tipos = libres().join(",");
    if (tipos !== ultimaCaja) { ultimaCaja = tipos; for (const q of api.players()) caja(q); }
  });
  for (const k of api.state.keys()) api.state.delete(k); // a restart forgets what was out
}, enMundo);

export default crearCapsulas();
