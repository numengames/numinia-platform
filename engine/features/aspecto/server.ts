// aspecto — server part (PZ3). The server owns every look. A person asks (a wardrobe: `usar`/`cambiar`; `volver`), walks into a zone,
// or someone who directs gives one (`dar`, or the cable's `da_aspecto`); the server checks it is one of the looks the world lists
// (entorno/aspectos.json; each one a house avatar or one of the world's own: a world's file is also checked with the same licence
// test as a person's own avatar, `api.avatarPropio`), that the person is not an AI, and then — in the middle of a short blink (the
// trip light, EFX3) — tells features/avatar (`viste` / `desviste`, server-only) to dress them. A temporary look (a zone, `segundos`)
// goes back to the person's own avatar on its own. Off (no file, or switched off): no state, no tick work, every person as they were.
// Pure helpers (`leerAspectos`, `resolver`, `opcionesDe`) are exported for the tests.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { esIA } from "../../packages/feature/src/es-ia.ts";
import { NO_PUEDE, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer, textoApagada, verbosDe } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { ARMARIOS_MAX, ASPECTOS_MAX, AVISA_TICKS, CAMBIO_TICKS, ID_ASPECTO, PROPIO, RADIO_MAX_M, RADIO_MIN_M, RADIO_ZONA_M, SEGUNDOS_MAX, USO_M, VER_M, ZONAS_MAX, aspecto } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { cortar, num } from "../valores.ts";
import catalogoCasa from "../../activos/avatares/catalogo-pagina.json" with { type: "json" }; // the house avatars a look may name (their place in the catalogue is their number); the slim twin of catalogo.json: only what the page reads

export type Mirada = { id: string; nombre: string };
export type Armario = { id: string; x: number; y: number; z: number; radio: number; etiqueta: string; aspectos: string[] };
export type Zona = { id: string; x: number; y: number; z: number; radio: number; etiqueta: string; aspecto: string; segundos: number };
export type Opciones = { activa?: boolean; aspectos?: Mirada[]; armarios?: Armario[]; zonas?: Zona[] };
/** What the world already lists: the house's avatars (id, name; the index in the catalogue IS the avatar's number) and the world's own (entorno/avatares.json). */
export type Catalogo = { casa: readonly Mirada[]; mundo: readonly (Mirada & { sha256: string })[] };
export type Eleccion = { tipo: "casa" | "subido"; modelo: number; sha: string; ext: string };
export const FICHERO = "aspectos.json", ESQUEMA = "numinia-engine/aspectos@1";
export const SIN_CATALOGO: Catalogo = { casa: [], mundo: [] };
const redondear = (n: number, d = 100): number => Math.round(n * d) / d;
const ID_COSA = /^[A-Za-z0-9_-]{1,16}$/;

/** The world's avatars the page lists in its own picker, as ids the file may name. World first, then the house's (a world's avatar of the same id wins). */
const conocidos = (c: Catalogo): Mirada[] => { const v = new Set<string>(), out: Mirada[] = []; for (const a of [...c.mundo, ...c.casa]) if (!v.has(a.id)) { v.add(a.id); out.push({ id: a.id, nombre: a.nombre }); } return out; };

/** `entorno/aspectos.json` (numinia-engine/aspectos@1): { activa?, aspectos: [{ id, nombre? }], armarios: [{ id?, x, y?, z, radio?, etiqueta?, aspectos?: [id] }], zonas: [{ id?, x, y?, z, radio?, etiqueta?, aspecto, segundos? }] }.
 * A look id must be one the world lists (house avatar or entorno/avatares.json). Each wrong line is left out with its path and how to fix it (never throws). No file = off (null). */
export function leerAspectos(crudo: unknown, cat: Catalogo = SIN_CATALOGO): { valor: Required<Opciones>; problemas: string[] } | null {
  if (crudo === undefined || crudo === null) return null;
  const problemas: string[] = [];
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor: { activa: false, aspectos: [], armarios: [], zonas: [] }, problemas: ["aspectos.json debe ser un objeto { activa, aspectos, armarios, zonas }"] };
  const o = crudo as Record<string, unknown>, sabidos = new Map(conocidos(cat).map((a) => [a.id, a.nombre] as const));
  if (o.activa !== undefined && typeof o.activa !== "boolean") problemas.push("activa: debe ser true o false");
  for (const k of ["aspectos", "armarios", "zonas"]) if (o[k] !== undefined && !Array.isArray(o[k])) problemas.push(`${k}: debe ser una lista`);
  const sobran = { aspectos: 0, armarios: 0, zonas: 0 };
  const aspectos: Mirada[] = [];
  (Array.isArray(o.aspectos) ? o.aspectos : []).forEach((s, i) => {
    const t = (typeof s === "string" ? { id: s } : s ?? {}) as Record<string, unknown>, id = String(t.id ?? "");
    if (!sabidos.has(id)) { problemas.push(`aspectos[${i}].id: «${cortar(id, 40)}» no es un avatar de este mundo (usa el id de uno de la casa o de entorno/avatares.json${sabidos.size ? `: ${[...sabidos.keys()].slice(0, 6).join(", ")}…` : ""})`); return; }
    if (aspectos.some((a) => a.id === id)) { problemas.push(`aspectos[${i}].id: «${id}» está repetido`); return; }
    if (aspectos.length >= ASPECTOS_MAX) { if (!sobran.aspectos++) problemas.push(`aspectos: como mucho ${ASPECTOS_MAX} (los demás no se usan)`); return; }
    aspectos.push({ id, nombre: cortar(typeof t.nombre === "string" && t.nombre.trim() ? t.nombre : sabidos.get(id) ?? id, 32) });
  });
  const lista = aspectos, permitidos = new Set(lista.map((a) => a.id));
  const sitio = (t: Record<string, unknown>, en: string): { x: number; y: number; z: number } | null => {
    const x = num(t.x), z = num(t.z), y = t.y === undefined ? 0 : num(t.y);
    if (x === null || z === null || Math.abs(x) > 2000 || Math.abs(z) > 2000) { problemas.push(`${en}: x y z en metros (x y z entre -2000 y 2000)`); return null; }
    if (y === null || y < -100 || y > 500) { problemas.push(`${en}.y: la altura de su suelo en metros (entre -100 y 500)`); return null; }
    return { x, y, z };
  };
  const radioDe = (t: Record<string, unknown>, def: number, en: string): number | null => {
    const r = t.radio === undefined ? def : num(t.radio);
    if (r === null || r < RADIO_MIN_M || r > RADIO_MAX_M) { problemas.push(`${en}.radio: de ${RADIO_MIN_M} a ${RADIO_MAX_M} metros`); return null; }
    return r;
  };
  const vistos = new Set<string>();
  const idDe = (t: Record<string, unknown>, def: string, en: string): string | null => {
    const id = t.id === undefined ? def : String(t.id);
    if (!ID_COSA.test(id)) { problemas.push(`${en}.id: «${cortar(id, 20)}» no vale (1–16 letras, cifras, - o _)`); return null; }
    if (vistos.has(id)) { problemas.push(`${en}.id: «${id}» está repetido (los armarios y las zonas comparten ids)`); return null; }
    vistos.add(id); return id;
  };
  const armarios: Armario[] = [];
  (Array.isArray(o.armarios) ? o.armarios : []).forEach((s, i) => {
    const t = (s ?? {}) as Record<string, unknown>, en = `armarios[${i}]`, p = sitio(t, en);
    if (!p) return;
    if (armarios.length >= ARMARIOS_MAX) { if (!sobran.armarios++) problemas.push(`armarios: como mucho ${ARMARIOS_MAX} (los demás no se usan)`); return; }
    const radio = radioDe(t, 1.2, en), id = idDe(t, `a${i + 1}`, en);
    if (radio === null || id === null) return;
    let suyos: string[] = [];
    if (t.aspectos !== undefined) {
      if (!Array.isArray(t.aspectos)) { problemas.push(`${en}.aspectos: una lista de ids de aspectos del mundo (o quítala: ofrece todos)`); return; }
      suyos = t.aspectos.map(String).filter((a, j) => permitidos.has(a) || (problemas.push(`${en}.aspectos[${j}]: «${cortar(a, 40)}» no está en la lista \`aspectos\` del fichero`), false));
    }
    armarios.push({ id, ...p, radio, etiqueta: cortar(typeof t.etiqueta === "string" && t.etiqueta.trim() ? t.etiqueta : `Armario ${armarios.length + 1}`, 60), aspectos: suyos });
  });
  const zonas: Zona[] = [];
  (Array.isArray(o.zonas) ? o.zonas : []).forEach((s, i) => {
    const t = (s ?? {}) as Record<string, unknown>, en = `zonas[${i}]`, p = sitio(t, en);
    if (!p) return;
    if (zonas.length >= ZONAS_MAX) { if (!sobran.zonas++) problemas.push(`zonas: como mucho ${ZONAS_MAX} (las demás no se usan)`); return; }
    const radio = radioDe(t, RADIO_ZONA_M, en), id = idDe(t, `z${i + 1}`, en), as = String(t.aspecto ?? ""), seg = t.segundos === undefined ? 0 : num(t.segundos);
    if (radio === null || id === null) return;
    if (!permitidos.has(as)) { problemas.push(`${en}.aspecto: «${cortar(as, 40)}» no está en la lista \`aspectos\` del fichero (el aspecto que se lleva dentro)`); return; }
    if (seg === null || seg < 0 || seg > SEGUNDOS_MAX) { problemas.push(`${en}.segundos: de 0 a ${SEGUNDOS_MAX} (0 = mientras estás dentro)`); return; }
    zonas.push({ id, ...p, radio, etiqueta: cortar(typeof t.etiqueta === "string" && t.etiqueta.trim() ? t.etiqueta : `Zona de disfraz ${zonas.length + 1}`, 60), aspecto: as, segundos: Math.round(seg) });
  });
  return { valor: { activa: o.activa !== false, aspectos: lista, armarios, zonas }, problemas };
}

/** The avatar a look id means, or null: the world's own (the sha256 and a file this server has, and the licence test of a person's own avatar passes), else the house's (its place in the catalogue). */
export function resolver(id: string, cat: Catalogo, ok: { activo(sha: string, ext: string): boolean; propio(sha: string, ext: string): string | null }): Eleccion | null {
  const w = cat.mundo.find((a) => a.id === id);
  if (w) return /^[0-9a-f]{64}$/.test(w.sha256) && ok.activo(w.sha256, "vrm") && ok.propio(w.sha256, "vrm") === null ? { tipo: "subido", modelo: 0, sha: w.sha256, ext: "vrm" } : null;
  const i = cat.casa.findIndex((a) => a.id === id);
  return i >= 0 ? { tipo: "casa", modelo: i, sha: "", ext: "" } : null;
}

/** The «id=name» menu of a wardrobe (and the names alone, to be read out). A wardrobe with no list of its own offers every look of the world. */
export function opcionesDe(a: Armario, todos: readonly Mirada[]): { opciones: string; lectura: string; ids: string[] } {
  const lista = a.aspectos.length ? todos.filter((m) => a.aspectos.includes(m.id)) : todos;
  const enc = new TextEncoder(), caben = (t: string) => enc.encode(t).length <= 500; // the event's text fields hold 512 bytes: whole entries only
  const op: string[] = [], le: string[] = [];
  for (const m of lista) {
    const o = `${m.id}=${cortar(m.nombre, 20)}`, l = cortar(m.nombre, 20);
    if (!caben([...op, o].join("|")) || !caben([...le, l].join(", "))) break;
    op.push(o); le.push(l);
  }
  return { opciones: op.join("|"), lectura: le.join(", "), ids: lista.map((m) => m.id) };
}

type Puesto = { id: string; origen: "armario" | "zona" | "orden"; zona: string; hasta: number };
type Pendiente = { id: string | null; origen: Puesto["origen"]; zona: string; segundos: number; cuando: number };

const enMundo: WorldPart = {
  files: ["aspectos.json", "avatares.json"],
  load: (w) => {
    // A look is an avatar the world already lists: a house one or one of entorno/avatares.json (the server checks its file and licence again when someone wears it)
    const avatares = w.read("avatares.json") as { avatares?: unknown } | null | undefined;
    const catalogo: Catalogo = {
      casa: (catalogoCasa as { modelos: { id: string; nombre: string }[] }).modelos.map((m) => ({ id: m.id, nombre: m.nombre })),
      mundo: (Array.isArray(avatares?.avatares) ? avatares!.avatares as { id?: unknown; nombre?: unknown; sha256?: unknown }[] : []).filter((a) => a && typeof a.id === "string" && typeof a.sha256 === "string").map((a) => ({ id: String(a.id), nombre: String(a.nombre ?? a.id), sha256: String(a.sha256) })),
    };
    const leido = leerAspectos(w.read("aspectos.json"), catalogo);
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] aspectos.json: ${pr}`);
    return crearAspecto(leido?.valor ?? null, w.io, catalogo, w.language);
  },
};
export const crearAspecto = (opts: Opciones | null = null, io?: EntornoMundo, cat: Catalogo = SIN_CATALOGO, /** the world's language */ idioma?: string) => serverPart(aspecto, (api: ServerApi) => {
  // a world without aspectos.json has none (off, cost 0); with it, the piece is on unless it says `activa: false`. Without a folder to write,
  // what the switch changed lives in the server's store, so it survives a restart
  const guardado = io?.escribir ? undefined : api.store.get("estado") as Partial<Opciones> | undefined;
  let encendido = guardado?.activa ?? (opts !== null && opts.activa !== false);
  let permitidos: Mirada[] = guardado?.aspectos ?? opts?.aspectos ?? [];
  let armarios: Armario[] = guardado?.armarios ?? opts?.armarios ?? [];
  let zonas: Zona[] = guardado?.zonas ?? opts?.zonas ?? [];
  const puestos = new Map<number, Puesto>();       // person -> the look they wear now
  const pend = new Map<number, Pendiente>();       // person -> a change waiting for the middle of the blink
  const dentro = new Map<number, string>();        // person -> the zone they stand in
  const avisados = new Map<number, number>();      // person -> the tick the notice was last said
  let caja = { x0: 0, z0: 0, x1: 0, z1: 0 };       // where any zone can be: a person outside it is skipped at once
  const medir = () => {
    caja = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
    for (const z of zonas) { caja.x0 = Math.min(caja.x0, z.x - z.radio); caja.x1 = Math.max(caja.x1, z.x + z.radio); caja.z0 = Math.min(caja.z0, z.z - z.radio); caja.z1 = Math.max(caja.z1, z.z + z.radio); }
  };
  const ok = { activo: (s: string, x: string) => api.activo(s, x), propio: (s: string, x: string) => api.avatarPropio(s, x) };
  const guardar = (cambios: Record<string, unknown>): string => {
    const r = guardarEnMundo(io, FICHERO, ESQUEMA, cambios, api.log);
    if (r === "sin carpeta") { api.store.set("estado", { activa: encendido, aspectos: permitidos, armarios, zonas, ...cambios }); return ""; }
    return r;
  };
  const nombreAspecto = (id: string) => permitidos.find((a) => a.id === id)?.nombre ?? id;
  const esDeIA = (e: number) => esIA(api.who(e)?.id);

  const poner = (c: Armario | Zona, tipo: "armario" | "zona") => {
    const nombres = permitidos.map((a) => a.nombre);
    const resumen = tipo === "armario" ? `Armario: cambia tu aspecto (${(opcionesDe(c as Armario, permitidos).lectura) || "sin aspectos"}). Pulsa E o di «cambiar de aspecto».` : `Zona de disfraz: mientras estés dentro, eres ${nombreAspecto((c as Zona).aspecto)}.`;
    const summary = tipo === "armario" ? `Wardrobe: change your look (${nombres.join(", ") || "no looks"}). Press E or say «change look».` : `Dressing zone: while you stand in it you are ${nombreAspecto((c as Zona).aspecto)}.`;
    api.state.set(c.id, { tipo, nombre: c.etiqueta, x: c.x, y: c.y, z: c.z, radio: c.radio, uso: tipo === "armario" ? USO_M : 0, resumen: cortar(resumen, 240), summary: cortar(summary, 240) }, { at: { x: c.x, z: c.z } });
  };
  const montar = () => { medir(); for (const a of armarios) if (!api.state.get(a.id)) poner(a, "armario"); for (const z of zonas) if (!api.state.get(z.id)) poner(z, "zona"); };
  const desmontar = () => { for (const k of api.state.keys()) api.state.delete(k); };

  /** The person is dressed (or undressed) for real: features/avatar changes the shared state, everyone's page draws it. */
  const vestir = (e: number, id: string | null, p: Pendiente, t: number) => {
    const nuevo = id === null ? null : resolver(id, cat, ok);
    if (id !== null && !nuevo) { api.rechazar(e, "Ese aspecto no está disponible ahora."); return; }
    const aviso = (avisados.get(e) ?? -Infinity) + AVISA_TICKS <= t;
    if (id === null) {
      if (!puestos.delete(e)) return;
      api.emit("desviste", { quien: e }, "server");
      if (aviso) { avisados.set(e, t); api.emit("vuelve", {}, { to: e }); }
    } else if (nuevo) {
      puestos.set(e, { id, origen: p.origen, zona: p.zona, hasta: p.segundos > 0 ? t + p.segundos * 20 : 0 });
      api.emit("viste", { quien: e, tipo: nuevo.tipo, modelo: nuevo.modelo, sha: nuevo.sha, ext: nuevo.ext }, "server");
      if (aviso) { avisados.set(e, t); api.emit("cambia", { aspecto: id, nombre: cortar(nombreAspecto(id), 60), temporal: p.origen === "zona" || p.segundos > 0 }, { to: e }); }
    }
  };
  const destello = (e: number, tipo: "sale" | "llega") => {
    const q = api.position(e);
    if (q) api.emit("destello", { quien: e, tipo, x: redondear(q.x), y: redondear(q.y), z: redondear(q.z) }, { near: e, radius: VER_M });
  };
  /** Ask for a change (an id, or null = their own avatar): the light takes the old look, CAMBIO_TICKS later the new one arrives. False = nothing to do. */
  const pedir = (e: number, id: string | null, origen: Puesto["origen"], zona = "", segundos = 0): boolean => {
    if (!encendido || esDeIA(e)) return false;
    const ahora = puestos.get(e);
    if (!pend.has(e)) {
      if ((id === null && !ahora) || (id !== null && ahora?.id === id)) { if (ahora && id !== null) puestos.set(e, { ...ahora, origen, zona, hasta: segundos > 0 ? api.tick() + segundos * 20 : 0 }); return false; }
      destello(e, "sale");
    }
    pend.set(e, { id, origen, zona, segundos, cuando: api.tick() + CAMBIO_TICKS });
    return true;
  };
  /** Everybody wears their own avatar again, at once (the switch went off). */
  const quitarTodo = () => {
    const t = api.tick();
    pend.clear(); dentro.clear();
    for (const e of [...puestos.keys()]) vestir(e, null, { id: null, origen: "orden", zona: "", segundos: 0, cuando: t }, t);
  };

  const encender = (e: number, activa: boolean) => {
    if (!puedeInterruptor(api, e)) return api.rechazar(e, NO_PUEDE);
    if (activa === encendido) return api.rechazar(e, activa ? "El cambio de aspecto ya está encendido." : "El cambio de aspecto ya está apagado.");
    if (activa) {
      let l = permitidos, a = armarios;
      if (!a.length && !zonas.length) { // first time, nothing placed: a wardrobe 2 m to the east of who turns it on, with the avatars the world lists
        const p = api.position(e);
        if (!p) return;
        if (!l.length) l = conocidos(cat).slice(0, 8).map((m) => ({ id: m.id, nombre: cortar(m.nombre, 32) }));
        if (!l.length) return api.rechazar(e, "Este mundo no lista ningún avatar: añade avatares a entorno/avatares.json o escribe entorno/aspectos.json.");
        a = [{ id: "a1", x: redondear(p.x + 2), y: redondear(p.y), z: redondear(p.z), radio: 1.2, etiqueta: "Armario 1", aspectos: [] }];
      }
      const fallo = guardar({ activa: true, aspectos: l, armarios: a, zonas });
      if (fallo) return api.rechazar(e, fallo);
      permitidos = l; armarios = a; encendido = true; montar();
      api.log(`[aspecto] ${api.nombreDe(e)} enciende el cambio de aspecto: ${permitidos.length} aspecto(s), ${armarios.length} armario(s), ${zonas.length} zona(s)`);
    } else {
      const fallo = guardar({ activa: false });
      if (fallo) return api.rechazar(e, fallo);
      encendido = false; quitarTodo(); avisados.clear(); desmontar();
      api.log(`[aspecto] ${api.nombreDe(e)} apaga el cambio de aspecto (todos vuelven a su avatar; la lista se guarda)`);
    }
    api.emit("encendido", { activa: encendido }, "all");
  };
  api.on("encender", conDeshacer(api, "aspecto", () => encendido, (e, m) => encender(e, m.activa === true)));
  vigilarPermiso(api);
  api.onJoin((e) => { api.emit("encendido", { activa: encendido }, { to: e }); });
  api.onLeave((e) => { puestos.delete(e); pend.delete(e); dentro.delete(e); avisados.delete(e); });

  const decirApagada = (e: number) => api.rechazar(e, textoApagada(idioma, "aspecto"));
  const verbo = verbosDe(api, () => encendido, decirApagada);
  const armario = (e: number, cosa: string): Armario | null => {
    const a = armarios.find((x) => x.id === cosa);
    if (!a) { api.rechazar(e, zonas.some((z) => z.id === cosa) ? "Eso es una zona de disfraz: basta con pisarla." : "No hay ese armario aquí."); return null; }
    if (!api.within(e, a.id)) { api.rechazar(e, `Acércate al armario «${a.etiqueta}» (a menos de ${USO_M} m).`); return null; }
    if (esDeIA(e)) { api.rechazar(e, "El cuerpo de una IA lo fija el mundo: no cambia de aspecto."); return null; }
    return a;
  };
  verbo("usar", (e, m) => {
    const a = armario(e, String(m.cosa));
    if (!a) return;
    const o = opcionesDe(a, permitidos);
    api.emit("menu", { cosa: a.id, nombre: a.etiqueta, opciones: o.opciones, lectura: o.lectura || "ninguno" }, { to: e });
  });
  verbo("cambiar", (e, m) => {
    const a = armario(e, String(m.cosa));
    if (!a) return;
    const id = String(m.aspecto);
    if (id === PROPIO) { if (!pedir(e, null, "armario")) api.rechazar(e, "Ya llevas tu propio aspecto."); return; }
    if (!ID_ASPECTO.test(id) || !opcionesDe(a, permitidos).ids.includes(id)) return api.rechazar(e, `«${cortar(id, 30)}» no está en este armario: abre el armario para ver lo que tiene.`);
    if (!resolver(id, cat, ok)) return api.rechazar(e, "Ese aspecto no está disponible ahora.");
    if (!pedir(e, id, "armario")) api.rechazar(e, `Ya eres ${nombreAspecto(id)}.`);
  });
  verbo("volver", (e) => {
    if (!pedir(e, null, "armario")) api.rechazar(e, "Ya llevas tu propio aspecto.");
  });
  /** Whoever directs (or rules) gives a look to a person, or to everybody; `segundos` 0 = until it is taken off. */
  const dar = (id: string | null, segundos: number, a: string): number => {
    const quienes = a.trim().toLowerCase() === "todos" ? [...api.players()] : [...api.players()].filter((p) => (api.who(p)?.nombre ?? "").trim().toLowerCase() === a.trim().toLowerCase());
    let hechos = 0;
    for (const p of quienes) if (pedir(p, id, "orden", "", segundos)) hechos++;
    return hechos;
  };
  api.on("dar", (e, m) => {
    if (!puedeInterruptor(api, e)) return api.rechazar(e, "Dar un aspecto es cosa de quien dirige aquí (permiso «Gestionar rituales», o el báculo del Director) o de quien manda en el mundo.");
    if (!encendido) return decirApagada(e);
    const id = String(m.aspecto), a = String(m.a ?? "").trim();
    if (!a) return api.rechazar(e, "Di a quién: el nombre de una persona o «todos».");
    if (id !== PROPIO && (!permitidos.some((x) => x.id === id) || !resolver(id, cat, ok))) return api.rechazar(e, `«${cortar(id, 30)}» no es un aspecto de este mundo${permitidos.length ? `: ${permitidos.map((x) => x.id).join(", ")}` : ""}.`);
    const n = dar(id === PROPIO ? null : id, Math.max(0, Math.min(SEGUNDOS_MAX, Math.round(Number(m.segundos) || 0))), a);
    if (!n) api.rechazar(e, `Nadie cambia: no encuentro a «${cortar(a, 30)}» aquí, o ya lleva ese aspecto (una IA no cambia de cuerpo).`);
    else api.log(`[aspecto] ${api.nombreDe(e)} da ${id} a ${cortar(a, 30)} (${n})`);
  });
  // the cable's «da_aspecto» (features/disparadores asks, one receiver, one owner): the look goes to whoever caused it
  api.listen("disparadores", "accion", (m) => {
    if (m.accion !== "da_aspecto") return false;
    const quien = Number(m.quien), id = String(m.aspecto ?? ""), seg = Math.max(0, Math.min(SEGUNDOS_MAX, Math.round(Number(m.segundos) || 0)));
    if (!encendido) { api.log("[aspecto] el cable da un aspecto, pero el cambio de aspecto está apagado en este mundo (enciéndelo en Funcionalidades)"); return true; }
    if (id !== PROPIO && (!permitidos.some((x) => x.id === id) || !resolver(id, cat, ok))) { api.log(`[aspecto] el cable pide «${cortar(id, 40)}» y este mundo no lo lista`); return true; }
    pedir(quien, id === PROPIO ? null : id, "orden", "", seg);
    return true;
  });

  api.onTick((t) => {
    if (!encendido) return; // zero cost with the piece off
    for (const [e, p] of pend) { // the middle of the blink: dress, then the light comes back
      if (t < p.cuando) continue;
      pend.delete(e);
      if (!api.position(e)) continue;
      vestir(e, p.id, p, t);
      destello(e, "llega");
    }
    for (const [e, p] of puestos) if (p.hasta > 0 && t >= p.hasta && !pend.has(e)) pedir(e, null, "orden"); // a temporary look ends
    if (!zonas.length) return;
    for (const e of api.players()) {
      const pos = api.position(e);
      let aqui: Zona | null = null;
      if (pos && pos.x >= caja.x0 && pos.x <= caja.x1 && pos.z >= caja.z0 && pos.z <= caja.z1) {
        for (const z of zonas) { const dx = pos.x - z.x, dz = pos.z - z.z; if (dx * dx + dz * dz <= z.radio * z.radio && Math.abs(pos.y - z.y) <= 3) { aqui = z; break; } }
      }
      const antes = dentro.get(e);
      if (aqui?.id === antes) continue;
      if (aqui) dentro.set(e, aqui.id); else dentro.delete(e);
      const llevo = puestos.get(e);
      if (antes && !aqui && llevo?.origen === "zona" && llevo.zona === antes && !pend.has(e)) pedir(e, null, "zona"); // leaving the zone that dressed them
      if (aqui) pedir(e, aqui.aspecto, "zona", aqui.id, aqui.segundos);
    }
  });

  if (encendido) { montar(); api.log(`aspecto: ${permitidos.length} aspecto(s), ${armarios.length} armario(s), ${zonas.length} zona(s)`); }
}, enMundo);

export default crearAspecto();
