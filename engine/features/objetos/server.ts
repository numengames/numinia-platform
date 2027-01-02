// objetos — server part (H1). The server decides everything: who may build (api.puede), that the model is in the
// library, the zone's limit, names for things that are not decoration, pinned things stay put. Every change is
// one state entry (no `at`: the whole zone gets it), saved as text (S4), and goes on the undo stack of whoever
// made it (by identity, I1; bots and agents without one by connection).
// U12: holes (huecos). `hueco` makes a picture a frame that waits for a work (and keeps that picture as the card it
// goes back to), `rellenar` puts an uploaded image in it — the server measures its pixels (api.medidas, from the file,
// never from the page) and fits it whole, centred, never distorted — and `vaciar` brings the card back. They work on
// a pinned hole too: it stays where it is, only its picture changes.
// This file mounts the part and keeps the plain verbs; beside it: geometria.ts (world box and ground), encargo.ts (an AI
// building for a person), deshacer.ts (undo and redo), emisor.ts (what a sound comes out of), huecos.ts, asentar.ts, and obra.ts (what they are handed).
import { quitarFirmas, serverPart } from "../../packages/feature/src/index.ts";
import type { Msg } from "../../packages/feature/src/index.ts";
import { ALTAVOZ, SIN_EMISOR, SIN_SUPERFICIE, objetos, PASO, OBJETOS_MAX, SOLIDOS_TOPE, OPS_VISTAS, TRAZOS, TIPOS, EXTENSIONES, colisionDe, motivoEnlace, LIMITES_AREA } from "./feature.ts";
import type { Tipo, Colision } from "./feature.ts";
import { IDIOMA_OBJETOS, textoObjetos } from "./textos.ts";
import biblioteca from "./biblioteca.json" with { type: "json" };
import { q, girado, sitioIgual, cajaEnMundo, sueloDe } from "./geometria.ts";
import type { Sembrado } from "../sembrado.ts";
import type { Caja } from "./geometria.ts";
import { escucharHuecos, esHueco } from "./huecos.ts";
import { escucharAsentar } from "./asentar.ts";
import { crearEncargos } from "./encargo.ts";
import type { Obra, Autor } from "./obra.ts";
import { crearPilas, escucharDeshacer } from "./deshacer.ts";
import { crearEmisores, escucharEmisor } from "./emisor.ts";
import { escucharFuentes } from "./fuentes-video.ts";
import { LISTAS } from "./listas-video.ts";
import { EXPERIMENTOS, conectarExperimentos } from "./experimentos.ts";
import { scenarioSwitches, type ScenarioSwitches } from "../scenario-switches.ts";
import { CONJUNTOS, instalarConjuntos } from "./conjuntos.ts";
import { CAMARAS, cameraFields, leerCamaras } from "./camaras.ts";
import { ARCHIVO, leerMandos, type Regla } from "./mandos-video.ts";
import { escucharReproduccion } from "./reproduccion.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { leerEspacioBase, DEFECTOS } from "../espaciobase/esquema.ts";
import { sembradoBase } from "../espaciobase/sembrado.ts";

export { cajaEnMundo, sueloDe, sueloDeClave } from "./geometria.ts";
export type { Sembrado };
export type Modelo = { id: string; nombre: string; modelo: string; fichero: string; licencia: string };
const enMundo: WorldPart = {
  files: ["espacio-base.json", ARCHIVO, CAMARAS, CONJUNTOS, EXPERIMENTOS, LISTAS],
  load: (w) => {
    const crudo = w.read("espacio-base.json"), leida = crudo === undefined ? null : leerEspacioBase(crudo), base = leida?.ok && leida.value.activa ? leida.value : null;
    const reglas = leerMandos(w.read(ARCHIVO), msg => w.log(msg));
    const camaras = leerCamaras(w.read(CAMARAS), msg => w.log(msg));
    const conjuntos = w.read(CONJUNTOS);
    const experimentos = w.read(EXPERIMENTOS);
    const listas = w.read(LISTAS);
    return listas !== undefined || experimentos !== undefined || conjuntos !== undefined || camaras.length || reglas.length || base || w.io.escribir || w.language !== undefined ? crearObjetos(undefined, base ? sembradoBase(base) : [], w.io.escribir ? sembradoBase(DEFECTOS) : [], w.language, reglas, camaras, conjuntos, experimentos, listas, scenarioSwitches(w)) : undefined;
  },
};
/** `modelos` only for tests; the real list is biblioteca.json. `sembrar` (H5, R-1: any world piece may ask for it): things planted ONCE, the first
 * time this world's objects start empty; after that the mark `sembrado` (in the store) says it was done, so a world that already had things of
 * its own, or whose builder deleted the planted one, never gets it back. They are ordinary things (move, delete, undo, rename all work). */
export const crearObjetos = (modelos: Modelo[] = biblioteca.modelos, sembrar: readonly Sembrado[] = [], alRestaurar: readonly Sembrado[] = [], /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma: string = IDIOMA_OBJETOS, reglas: readonly Regla[] = [], camaras: readonly string[] = [], conjuntos?: unknown, experimentos?: unknown, listas?: unknown, switches?: ScenarioSwitches) => serverPart(objetos, (api) => {
  const tx = (clave: string, vars?: Record<string, string | number>) => textoObjetos(idioma, clave, vars);
  const enBiblioteca = new Map(modelos.map((m) => [m.modelo, m]));
  // B4: each thing remembers its height ABOVE the ground (`s:<id>` in the store, never sent to pages), so when the ground changes it keeps that
  // height over the new one instead of its absolute y (floating or buried). A thing saved before this has none: it reads as 0 = sits on the ground.
  const sueloAhora = () => sueloDe(api.estadoDe("espacio-base").get("mundo"), api.estadoDe("naturaleza").get("mundo"));
  /** Save a thing's entry and how high it stands over the ground it is on now. */
  const guardar = (id: string, o: Msg) => {
    api.state.set(id, o);
    api.store.set(`s:${id}`, q(Number(o.y) - sueloAhora().altura(Number(o.x), Number(o.z)), PASO.pos));
  };
  const rechazar = (from: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: from }); return false; };
  // T1: besides telling the author (`hecho`, to its page), say who did what to the server's own listeners (`hizo`, scope «server»:
  // features/misiones counts a builder's steps with it). `mueve`/`gira`/`escala` say what a `mover` really changed, `oculto` what an `ajustar` left.
  const hecho = (from: number, id: string, accion: string, extra: { mueve?: boolean; gira?: boolean; escala?: boolean; oculto?: boolean } = {}) => {
    api.emit("hecho", { id, accion }, { to: from });
    api.emit("hizo", { quien: from, id, accion, mueve: extra.mueve === true, gira: extra.gira === true, escala: extra.escala === true, oculto: extra.oculto === true }, "server");
  };
  const encargo = crearEncargos({ api, idioma, tx, rechazar });
  const { efectivo, quien, viaDe, propio, puede, cupoLibre, cupoGastado } = encargo;
  // A06-M8: an AI changes only what IT signed (or, during an `encargo`, what belongs to that person), unless the world's owner lets AIs touch
  // the rest (api.puede «construir-ajeno»). No author (old or planted things) = another's. People are not limited by this.
  const esIA = (e: number) => api.who(e)?.id.startsWith("ia-") === true;
  const suyo = (from: number, id: string): boolean => {
    if (!esIA(from) || api.puede(from, "construir-ajeno")) return true;
    const autor = (api.store.get(`a:${id}`) as Autor | undefined)?.autor;
    return !!autor && (autor === api.who(from)?.id || autor === api.who(efectivo(from))?.id);
  };
  // A06-M8: what other pieces would do to things by themselves (a cable's receivers, a change of ground) asks here first; true = veto.
  // A name, a person of the adventure or a mover has no author, so for an AI it is another's.
  api.listen("disparadores", "tocaria", (m) => !suyo(Number(m.quien), String(m.objeto)));
  /** The thing a verb is about; `cambia` false = it is only read (`duplicar`). */
  const objeto = (from: number, id: unknown, cambia = true) => {
    const o = api.state.get(String(id));
    if (!o) return void rechazar(from, tx("no_hay_objeto", { id: String(id) }));
    if (cambia && !suyo(from, String(id))) return void rechazar(from, tx("ajeno"));
    return o;
  };
  /** Tell an AI (only it) which things are its own, so its `mirar` can say «tuyo» or «de otro» without any author travelling. */
  const decirTuyos = (e: number, ids: readonly string[]) => { for (let i = 0; i < ids.length; i += 64) api.emit("tuyos", { ids: ids.slice(i, i + 64).join(",") }, { to: e }); };
  const { pilas, rehechos, apuntar, enLote } = crearPilas({ api, quien, viaDe });
  const autorDe = (id: string) => api.store.get(`a:${id}`) as Autor | undefined;
  const firmar = (from: number, id: string) => {
    const w = api.who(efectivo(from));
    api.store.set(`a:${id}`, { autor: w?.id ?? null, nombre: w?.nombre ?? null, cuando: new Date().toISOString() } satisfies Autor);
    if (esIA(from) && efectivo(from) === from) decirTuyos(from, [id]);
  };
  api.onPersona({ olvidar: (id) => { // what they placed stays, unsigned; also in the undo piles, or an undo would sign it again
    quitarFirmas(api.store, "a:", id);
    for (const p of [pilas, rehechos]) {
      p.delete(id);
      for (const cambios of p.values()) for (const c of cambios) for (const it of c.items) if (it.autor?.autor === id) it.autor = { ...it.autor, autor: null, nombre: null };
    }
  } });
  const nuevoId = () => {
    let n = Number(api.store.get("siguiente") ?? 1);
    while (api.state.get(`o${n.toString(36)}`)) n++;
    api.store.set("siguiente", n + 1);
    return `o${n.toString(36)}`;
  };
  /** U10: a thing after a change of place, with its world box redone when it is solid (its own box is in the store). */
  const conCaja = (id: string, o: Msg): Msg => {
    const c = api.store.get(`c:${id}`) as Caja | undefined;
    return o.solido && c ? { ...o, ...cajaEnMundo(o, c) } : o;
  };
  const caben = (from: number) => api.state.keys().length < OBJETOS_MAX || rechazar(from, tx("zona_llena", { max: OBJETOS_MAX }));
  /** SOL1: a change that leaves more solid things than the simulation honours is NOT refused (the thing lands, as always) but the builder is told:
   * the ones beyond SOLIDOS_TOPE (in key order) stop nobody. Counts the same way the simulation does (a box with width and depth). */
  const avisarSolidos = (from: number) => {
    let n = 0;
    for (const k of api.state.keys()) { const o = api.state.get(k); if (o && o.solido === true && Number(o.bx1) > Number(o.bx0) && Number(o.bz1) > Number(o.bz0)) n++; }
    if (n > SOLIDOS_TOPE) api.emit("aviso", { motivo: tx("solidos_tope", { n: n - SOLIDOS_TOPE, max: SOLIDOS_TOPE }) }, { to: from });
  };
  /** J18b story 6: the brush's caps, decided here (a page that skips its own checks gets nowhere). A stroke costs `points × 16` triangles; one person
   * holds at most TRAZOS.porConstructor live strokes (counted by who signed them, so deleting or undoing one gives the place back), and the whole world
   * at most TRAZOS.triangulosMundo. A stroke whose file is gone counts as a full one. `modelo` is the sha256 of the .trazo being placed or copied. */
  const trazoCabe = (from: number, puntos: number) => {
    const mio = api.who(efectivo(from))?.id ?? null;
    let suyos = 0, triangulos = puntos * TRAZOS.triangulosPorPunto;
    for (const k of api.state.keys()) {
      const o = api.state.get(k);
      if (!o || o.tipo !== "trazo") continue;
      triangulos += (api.trazoPuntos(String(o.modelo)) ?? TRAZOS.puntosMax) * TRAZOS.triangulosPorPunto;
      if (((api.store.get(`a:${k}`) as Autor | undefined)?.autor ?? null) === mio) suyos++;
    }
    if (suyos >= TRAZOS.porConstructor) return rechazar(from, tx("trazos_tuyos", { max: TRAZOS.porConstructor }));
    if (triangulos > TRAZOS.triangulosMundo) return rechazar(from, tx("trazos_mundo"));
    return true;
  };
  const sinNombre = (from: number, nombre: string, decorado: boolean) => !decorado && !nombre && !rechazar(from, tx("sin_nombre"));
  /** Why `from` may not have video `id`, as it is in `o`, drawn on the mesh it names; "" = it may (or it names none). The mesh's own name is
   * checked by the page that draws it: the server does not open the model. `vuelve` = the model comes back in this same step (undo). */
  const mallaNo = (from: number, id: string, o: Msg, vuelve = false): string => {
    if (o.superficie !== "malla") return "";
    const destino = String(o.superficieDestino), malla = String(o.superficieMalla), d = api.state.get(destino);
    if (!d && !vuelve) return tx("no_hay_objeto", { id: destino });
    if (d && !suyo(from, destino)) return tx("ajeno");
    if (d && (d.tipo ?? "modelo") !== "modelo") return tx("superficie_solo_modelo", { nombre: String(d.nombre || destino) });
    if (!malla) return tx("superficie_sin_malla");
    for (const k of api.state.keys()) {
      const v = api.state.get(k);
      if (k !== id && v?.superficie === "malla" && v.superficieDestino === destino && v.superficieMalla === malla) return tx("superficie_ocupada", { nombre: String(v.nombre || k) });
    }
    return "";
  };
  const obra: Obra = { api, idioma, tx, rechazar, puede, objeto, apuntar, conCaja, hecho, esIA, suyo, sueloAhora };

  // M6 (objetos v6): a thing saved before `colision` existed reads as `caja` when it was solid; written once so what
  // is saved says it too (the page and the simulation keep reading `solido`).
  for (const k of api.state.keys()) {
    const o = api.state.get(k);
    if (o && o.solido === true && colisionDe(o) !== String(o.colision)) api.state.set(k, { ...o, colision: colisionDe(o) });
  }

  /** Plant things as ordinary objects (H5 at birth, H8 `restaurar`). */
  const plantar = (lista: readonly Sembrado[]) => {
    for (const t of lista) {
      const m = modelos.find((x) => x.id === t.modelo);
      if (!m) { api.log(`[objetos] sembrar: «${t.modelo}» no está en la biblioteca (no pongo nada)`); continue; }
      const s = q(t.escala ?? 1, PASO.escala), f = t.forma ?? [1, 1, 1], id = nuevoId();
      guardar(id, {
        modelo: m.modelo, x: q(t.x, PASO.pos), y: q(t.y, PASO.pos), z: q(t.z, PASO.pos), rx: 0, ry: girado(t.ry ?? 0), rz: 0, sx: q(s * f[0], PASO.escala), sy: q(s * f[1], PASO.escala), sz: q(s * f[2], PASO.escala),
        nombre: t.nombre, decorado: false, fijado: false, animar: true, tipo: "modelo", ext: "glb", oculto: false, volumen: 1, solido: false, colision: "ninguna",
      });
      api.log(`[objetos] sembrado «${t.nombre}» (${id})`);
    }
  };
  if (sembrar.length > 0 && !api.store.get("sembrado")) {
    api.store.set("sembrado", true);
    if (api.state.keys().length === 0) plantar(sembrar);
  }

  const deConjuntos = instalarConjuntos(conjuntos, api, enBiblioteca, nuevoId, guardar, { reglas: reglas.length, listas: Array.isArray(listas) ? listas.length : 0 });
  const avisar = (e: number) => {
    const construir = propio(e, "construir");
    api.emit("permiso", { construir }, { to: e });
    experiments?.reader(e, construir);
  };
  api.onJoin(avisar);
  const cameraEvents = camaras.map(cameraFields);
  api.onJoin(e => {
    api.emit("camaraMundo", { datos: "", resto: "" }, { to: e });
    for (const camera of cameraEvents) api.emit("camaraMundo", camera, { to: e });
  });
  api.onIdentify((e) => {
    avisar(e);
    if (esIA(e)) decirTuyos(e, api.state.keys().filter((k) => (api.store.get(`a:${k}`) as Autor | undefined)?.autor === api.who(e)!.id));
  });
  api.listen("roles", "cambio", (m) => { avisar(Number(m.quien)); return true; }); // H3: a role given or taken
  // D-041 (the cable): a receiver `muestra` / `oculta` names one of our things by id or by exact name; the world's own
  // file asked for it, so no builder permission is checked. `oculto` = not drawn while playing (seen while building).
  api.listen("disparadores", "accion", (m) => {
    if (m.accion !== "muestra" && m.accion !== "oculta") return false;
    const ref = String(m.objeto ?? ""), id = api.state.get(ref) ? ref : api.state.keys().find((k) => String(api.state.get(k)?.nombre ?? "") === ref);
    const o = id ? api.state.get(id) : undefined;
    if (!id || !o) {
      const pnj = api.estadoDe("pnj"); // a person of the adventure answers its own `muestra` / `oculta` (features/misiones): say nothing then
      if (pnj.get(ref) || pnj.keys().some((k) => String(pnj.get(k)?.nombre ?? "") === ref)) return false;
      api.log(`[objetos] el cable pide ${m.accion} «${ref.slice(0, 60)}» y no hay tal objeto`); return true;
    }
    const oculto = m.accion === "oculta";
    if (o.oculto !== oculto) api.state.set(id, { ...o, oculto });
    return true;
  });

  // habitante@1 `apariencia.objeto`: an AI that takes the place of a planted thing («Moñoni 1») leaves ONE body in the world. While it is
  // connected the thing (and its «<name> boca» companion, how espaciobase plants a moñoni's smile) is `oculto`, like the cable's `oculta`;
  // when the AI leaves, or a fresh pass says it no longer replaces it, the thing shows again. Only what THIS code hid is shown again, and
  // the ids are kept in the store (`ocultosIA`) so a restart with nobody connected never leaves a thing hidden for good.
  const ocultosPor = new Map<string, Set<number>>(), objetoDe = new Map<number, string>(); // thing id → AIs hiding it; AI entity → the name it replaces
  const guardarOcultos = () => api.store.set("ocultosIA", [...ocultosPor.keys()]);
  for (const id of (api.store.get("ocultosIA") as string[] | undefined) ?? []) { const o = api.state.get(id); if (o && o.oculto === true) api.state.set(id, { ...o, oculto: false }); }
  api.store.set("ocultosIA", []);
  const devolver = (entity: number) => {
    if (!objetoDe.delete(entity)) return;
    for (const [id, quienes] of [...ocultosPor]) {
      if (!quienes.delete(entity) || quienes.size > 0) continue;
      ocultosPor.delete(id);
      const o = api.state.get(id);
      if (o && o.oculto === true) api.state.set(id, { ...o, oculto: false });
    }
    guardarOcultos();
  };
  const sustituir = (entity: number, nombre: string) => {
    if (objetoDe.get(entity) === nombre) return;
    devolver(entity);
    if (!nombre) return;
    const ids = api.state.keys().filter((k) => { const n = String(api.state.get(k)?.nombre ?? ""); return n === nombre || n === `${nombre} boca`; });
    if (ids.length === 0) { api.log(`[objetos] una IA pide sustituir «${nombre.slice(0, 60)}» y no hay tal objeto plantado`); return; }
    objetoDe.set(entity, nombre);
    for (const id of ids) {
      const o = api.state.get(id);
      if (!o || (o.oculto === true && !ocultosPor.has(id))) continue; // already hidden by somebody else: not ours to show again
      (ocultosPor.get(id) ?? ocultosPor.set(id, new Set()).get(id)!).add(entity);
      if (o.oculto !== true) api.state.set(id, { ...o, oculto: true });
    }
    guardarOcultos();
  };
  api.listen("roles", "ia", (m) => { encargo.escalon(Number(m.quien), typeof m.escalon === "number" ? m.escalon : -1); sustituir(Number(m.quien), String(m.cuerpoObjeto ?? "")); });
  api.onLeave((entity) => { devolver(entity); encargo.alSalir(entity); });

  encargo.escuchar();

  // R3-OPS: a `colocar` (or a `duplicar`) that carries an operation number (`op` ≠ 0, put there by the page and by the AI's body) is answered once: the same number with
  // the same content from the same person is a resend of the transport, so it places nothing and only repeats the receipt of the first. A number that
  // comes with other content is a new operation. `op` 0 (an older page) behaves as before. The window is OPS_VISTAS numbers per person, forgotten on leaving.
  const colocadas = new Map<number, { op: number; clave: string; id: string }[]>();
  const claveColocar = (m: Msg) => JSON.stringify([m.modelo, m.x, m.y, m.z, m.ry, m.nombre, m.decorado, m.tipo ?? "", m.ext ?? ""]);
  api.onLeave((entity) => { colocadas.delete(entity); });
  /** A numbered operation already done: only the receipt again (no `hizo`, no quota). True = it was a resend. */
  const yaHecha = (from: number, op: number, clave: string, accion: "colocar" | "duplicar"): boolean => {
    const previa = op !== 0 ? (colocadas.get(from) ?? []).find((v) => v.op === op && v.clave === clave) : undefined;
    if (previa && api.state.get(previa.id)) api.emit("hecho", { id: previa.id, accion }, { to: from });
    return previa !== undefined;
  };
  // One entry per (number, content): a number reused with other content keeps the older entry, so a late resend of the first copy is still told from a new operation. Same bound: OPS_VISTAS entries.
  const anotar = (from: number, op: number, clave: string, id: string) => {
    if (op === 0) return;
    const vistas = colocadas.get(from) ?? [];
    vistas.push({ op, clave, id }); if (vistas.length > OPS_VISTAS) vistas.shift();
    colocadas.set(from, vistas);
  };
  api.on("colocar", (from, m) => {
    const op = Number(m.op ?? 0) || 0, clave = op !== 0 ? claveColocar(m) : "";
    if (yaHecha(from, op, clave, "colocar")) return;
    if (!puede(from) || !caben(from) || !cupoLibre(from)) return;
    const modelo = String(m.modelo), nombre = String(m.nombre).trim(), decorado = m.decorado === true;
    const tipo = (TIPOS as readonly string[]).includes(String(m.tipo)) ? String(m.tipo) as Tipo : "modelo", ext = String(m.ext || "glb").toLowerCase();
    if (!EXTENSIONES[tipo].includes(ext)) return void rechazar(from, tx("extension", { tipo, lista: EXTENSIONES[tipo].map((e) => `.${e}`).join(", "), ext }));
    if (!(tipo === "modelo" && enBiblioteca.has(modelo)) && !api.activo(modelo, ext)) return void rechazar(from, tipo === "modelo" ? tx("modelo_no") : tx("fichero_no", { ext }));
    if (sinNombre(from, nombre, decorado)) return;
    if (tipo === "trazo" && !trazoCabe(from, api.trazoPuntos(modelo) ?? TRAZOS.puntosMax)) return;
    const id = nuevoId();
    guardar(id, {
      modelo, x: q(m.x, PASO.pos), y: q(m.y, PASO.pos), z: q(m.z, PASO.pos), rx: 0, ry: girado(Number(m.ry)), rz: 0,
      sx: tipo === "sonido" ? 3 : 1, sy: tipo === "sonido" ? 3 : 1, sz: tipo === "sonido" ? 3 : 1, nombre, decorado, fijado: false, animar: true,
      tipo, ext, oculto: false, volumen: 1, solido: false, colision: "ninguna",
    });
    firmar(from, id);
    apuntar(from, { id, antes: null });
    cupoGastado(from);
    anotar(from, op, clave, id);
    hecho(from, id, "colocar");
  });

  // A sound may come out of another thing (emisor.ts): every verb below that moves, turns, scales or deletes a thing ends in `emisores.tras`,
  // which carries only the sounds `from` could move by hand.
  const emisores = crearEmisores({ api, guardar, suyo });
  const experiments = conectarExperimentos(experimentos, obra, guardar, id => emisores.tras(id), switches);
  const reproduccion = escucharReproduccion(obra, [...reglas, ...deConjuntos.reglas], listas, deConjuntos.listas);
  const fuentes = escucharFuentes(obra, reproduccion.olvidar);
  /** Put thing `id` (already looked up as `o`) where `m` says, with the scale `sy` on its own height. */
  const colocarEnSitio = (from: number, id: string, o: Msg, m: Msg, sy: unknown, opts: { mover?: boolean; lote?: string }) => {
    apuntar(from, { id, antes: o }, opts);
    const nuevo = conCaja(id, {
      ...o, x: q(m.x, PASO.pos), y: q(m.y, PASO.pos), z: q(m.z, PASO.pos),
      rx: girado(Number(m.rx)), ry: girado(Number(m.ry)), rz: girado(Number(m.rz)),
      sx: q(m.sx, PASO.escala), sy: q(sy, PASO.escala), sz: q(m.sz, PASO.escala),
    });
    guardar(id, emisores.anclar(nuevo));
    emisores.tras(id, from, enLote(from, opts.lote));
    const cambia = (...k: string[]) => k.some((c) => Number(o[c]) !== Number(nuevo[c]));
    hecho(from, id, "mover", { mueve: cambia("x", "y", "z"), gira: cambia("rx", "ry", "rz"), escala: cambia("sx", "sy", "sz") });
  };

  api.on("mover", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.fijado && (esHueco(o) || !sitioIgual(o, m))) return void rechazar(from, tx("fijado_mover")); // EDI1: a pinned thing keeps its spot but may be turned and scaled (a hole stays fully still)
    colocarEnSitio(from, id, o, m, m.sy, { mover: true, lote: String(m.lote || "") });
  });

  // moverCon (R-1: a piece any world may use): a thing and its companion (a creature's mouth, a wing) move in ONE message,
  // so a driver (a session that moves a bolita) pays one slot of the per-player rate for both, not two. The companion takes the
  // same place, turn and scale except its own height scale (`syCon`); both are one undo step.
  api.on("moverCon", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id), idCon = String(m.con);
    if (!o) return;
    if (idCon === id) return void rechazar(from, tx("companero_propio"));
    const c = objeto(from, idCon);
    if (!c) return;
    if (o.fijado || c.fijado) return void rechazar(from, tx("fijado_mover"));
    const lote = String(m.lote || "") || `c${id}`.slice(0, 16);
    colocarEnSitio(from, id, o, m, m.sy, { mover: true, lote });
    colocarEnSitio(from, idCon, c, m, m.syCon, { mover: true, lote });
  });

  api.on("girar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.fijado && esHueco(o)) return void rechazar(from, tx("fijado_girar")); // EDI1: only a pinned hole stays fully still; the rest may be turned
    apuntar(from, { id, antes: o });
    api.state.set(id, conCaja(id, { ...o, ry: girado(Number(o.ry) + Number(m.grados)) }));
    emisores.tras(id, from);
    hecho(from, id, "girar", { gira: true });
  });

  api.on("duplicar", (from, m) => {
    const op = Number(m.op ?? 0) || 0, clave = op !== 0 ? JSON.stringify(["duplicar", m.id]) : "";
    if (yaHecha(from, op, clave, "duplicar")) return;
    if (!puede(from) || !caben(from) || !cupoLibre(from)) return;
    const o = objeto(from, m.id, false);
    if (!o) return;
    if (o.tipo === "trazo" && !trazoCabe(from, api.trazoPuntos(String(o.modelo)) ?? TRAZOS.puntosMax)) return;
    const id = nuevoId(), c = api.store.get(`c:${String(m.id)}`), v = api.store.get(`v:${String(m.id)}`);
    if (c) api.store.set(`c:${id}`, c);
    if (v) api.store.set(`v:${id}`, v); // U12: a copied hole keeps its card
    // a mesh shows one video: the copy of a video drawn on one starts flat (a curve is copied). The copy of a sound comes out of no thing: whoever copies may not have a say over it
    guardar(id, conCaja(id, { ...o, fuenteVideo: "", salidaVideo: "auto", ...(o.superficie === "malla" ? SIN_SUPERFICIE : {}), ...SIN_EMISOR, x: q(Math.min(2000, Number(o.x) + 1), PASO.pos), fijado: false }));
    firmar(from, id);
    apuntar(from, { id, antes: null });
    cupoGastado(from);
    anotar(from, op, clave, id);
    hecho(from, id, "duplicar");
    if (o.solido === true) avisarSolidos(from);
  });

  // H8 (R-1): «restaurar el mundo» — everything built goes, and what the world is born with (`alRestaurar`: the espacio base's logo and moñoni) is planted again.
  // Whoever may build; nothing is kept (not even what is «fijado»), and nobody can undo it (the undo piles are emptied: they would bring the old things back).
  api.on("reiniciar", (from) => {
    if (!puede(from)) return;
    if (esIA(from) && !api.puede(from, "construir-ajeno")) return void rechazar(from, tx("ajeno")); // A06-M8: it takes everything
    const n = api.state.keys().length;
    // saved phases go first (also of groups no longer declared): an interrupted restore must not replay them
    for (const k of api.store.keys()) if (k.startsWith("exp:")) api.store.delete(k);
    experiments?.restore();
    for (const k of [...api.state.keys()]) { api.state.delete(k); api.store.delete(`a:${k}`); api.store.delete(`c:${k}`); api.store.delete(`s:${k}`); api.store.delete(`v:${k}`); }
    pilas.clear(); rehechos.clear(); emisores.olvidar();
    api.store.set("sembrado", true);
    plantar(alRestaurar);
    api.log(`[objetos] restaurado por la entidad ${from}: ${n} quitados, ${alRestaurar.length} sembrados`);
    reproduccion.limpiar();
    hecho(from, "", "reiniciar");
  });

  // J18b: «does a stroke of this many points fit?» — asked by the page BEFORE it uploads the file, so a refused stroke leaves nothing in /a/.
  // Same rule as `colocar` (trazoCabe); the answer is only a courtesy, `colocar` still decides.
  api.on("cupo", (from, m) => {
    if (!puede(from)) return;
    const puntos = Math.max(1, Math.min(TRAZOS.puntosMax, Math.round(Number(m.puntos)) || TRAZOS.puntosMax));
    if (trazoCabe(from, puntos)) api.emit("cabe", { puntos }, { to: from });
  });

  api.on("borrar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.fijado) return void rechazar(from, tx("fijado_borrar"));
    apuntar(from, { id, antes: o, autor: autorDe(id), sueltos: emisores.sueltos(id) }, { lote: String(m.lote || "") });
    api.state.delete(id);
    if (o.tipo === "video") fuentes.baja(id, o.fuenteVideo);
    api.store.delete(`a:${id}`); api.store.delete(`s:${id}`);
    emisores.tras(id, from);
    hecho(from, id, "borrar");
  });

  api.on("fijar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    apuntar(from, { id, antes: o }, { lote: String(m.lote || "") });
    api.state.set(id, { ...o, fijado: m.fijado === true });
    hecho(from, id, "fijar");
  });

  api.on("nombrar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id), nombre = String(m.nombre).trim(), decorado = m.decorado === true;
    if (!o || sinNombre(from, nombre, decorado)) return;
    apuntar(from, { id, antes: o });
    api.state.set(id, { ...o, nombre, decorado });
    hecho(from, id, "nombrar");
  });

  // U10: hidden (spheres of sound), volume, and solid: the page measures the model's own box and sends it with solido.
  // M6: `colision` says how (ninguna, caja, malla); a page from before sends only `solido: true`, which is `caja`.
  api.on("ajustar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    const colision: Colision = m.colision === "malla" ? "malla" : m.colision === "caja" || m.solido === true ? "caja" : "ninguna";
    const solido = colision !== "ninguna";
    if (solido && o.tipo === "sonido") return void rechazar(from, tx("sonido_solido"));
    if (solido && o.tipo === "trazo") return void rechazar(from, tx("trazo_solido"));
    if (colision === "malla" && o.tipo !== "modelo") return void rechazar(from, tx("malla_solo_modelo"));
    if (solido) {
      const c: Caja = [m.bx0, m.by0, m.bz0, m.bx1, m.by1, m.bz1].map((v) => q(v, PASO.pos)) as Caja;
      if (c[3] - c[0] > 0.01 && c[4] - c[1] > 0.01 && c[5] - c[2] > 0.01) api.store.set(`c:${id}`, c);
      else if (!api.store.get(`c:${id}`)) return void rechazar(from, tx("falta_caja"));
    }
    const enlace = String(m.enlace ?? "").trim(), motivo = motivoEnlace(enlace, idioma);
    if (motivo) return void rechazar(from, motivo);
    apuntar(from, { id, antes: o });
    const alcance = ["burbuja", "zona", "todos"].includes(String(m.alcance)) ? String(m.alcance) : "burbuja";
    const grupo = ["musica", "efectos", "ambiente"].includes(String(m.grupo)) ? String(m.grupo) : "auto"; // H5: a page from before sends none = auto
    const n = { ...o, oculto: m.oculto === true, volumen: q(Math.max(0, Math.min(1, Number(m.volumen))), 0.01), solido, colision, alcance, grupo, radio: q(Math.max(0.5, Math.min(200, Number(m.radio) || 8)), 0.1), enlace };
    api.state.set(id, solido ? conCaja(id, n) : { ...n, bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 });
    hecho(from, id, "ajustar", { oculto: n.oculto });
    if (solido) avisarSolidos(from);
  });

  // TRE1: which solid things the climbing piece (features/trepar) may climb; the simulation reads `trepable` from this state.
  api.on("trepable", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    const on = m.trepable === true;
    if (on && o.solido !== true) return void rechazar(from, tx("trepable_no_solido", { nombre: String(o.nombre || id) }));
    if ((o.trepable === true) === on) return void hecho(from, id, "ajustar");
    apuntar(from, { id, antes: o });
    api.state.set(id, { ...o, trepable: on });
    hecho(from, id, "ajustar");
  });

  // A sound's own area. The radius stays in the scale (one number, as always), so shape and radius change in one message and one undo step.
  api.on("area", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.tipo !== "sonido") return void rechazar(from, tx("area_solo_sonido", { nombre: String(o.nombre || id) }));
    const [min, max] = LIMITES_AREA.radio, r = Number(m.radio) > 0 ? q(Math.max(min, Math.min(max, Number(m.radio))), PASO.escala) : null;
    apuntar(from, { id, antes: o });
    api.state.set(id, { ...o, ...(r === null ? {} : { sx: r, sy: r, sz: r }), areaForma: m.areaForma, areaAltura: m.areaAltura, areaEscucha: m.areaEscucha, areaInicio: m.areaInicio, areaBorde: m.areaBorde });
    hecho(from, id, "ajustar", { escala: r !== null && r !== Number(o.sx) });
    const defaults = { areaForma: "auto", areaAltura: 3, areaEscucha: "espacial", areaInicio: 0.5, areaBorde: 1 };
    if ((r !== null && r !== Number(o.sx)) || Object.entries(defaults).some(([k, v]) => (o[k] ?? v) !== (m[k] ?? v)))
      api.emit("hizo", { quien: from, id, accion: "area_sonido" }, "server");
  });

  // Where a video's picture is drawn. A mesh belongs to ANOTHER thing, so whoever asks must be allowed to change both (mallaNo).
  api.on("superficie", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.tipo !== "video") return void rechazar(from, tx("superficie_solo_video", { nombre: String(o.nombre || id) }));
    const nueva = { ...o, ...SIN_SUPERFICIE };
    if (m.superficie === "curva" && Math.round(Number(m.superficieArco)) !== 0) Object.assign(nueva, { superficie: "curva", superficieArco: m.superficieArco });
    if (m.superficie === "malla") Object.assign(nueva, { superficie: "malla", superficieDestino: String(m.superficieDestino), superficieMalla: String(m.superficieMalla) });
    const no = mallaNo(from, id, nueva);
    if (no) return void rechazar(from, no);
    apuntar(from, { id, antes: o });
    api.state.set(id, nueva);
    hecho(from, id, "ajustar");
    if (Object.entries(SIN_SUPERFICIE).some(([k, v]) => (o[k] ?? v) !== (nueva as Msg)[k]))
      api.emit("hizo", { quien: from, id, accion: "superficie_video" }, "server");
  });

  /** The house speaker, placed as `colocar` would (room, quota, signature), standing where the sound is. */
  const ponerAltavoz = (from: number, sitio: Msg, lote: string): string => {
    if (!caben(from) || !cupoLibre(from)) return "";
    const id = nuevoId();
    guardar(id, { modelo: ALTAVOZ, x: sitio.x, y: sitio.y, z: sitio.z, rx: 0, ry: sitio.ry, rz: 0, sx: 1, sy: 1, sz: 1, nombre: tx("altavoz"), decorado: false, fijado: false, animar: true,
      tipo: "modelo", ext: "glb", oculto: false, volumen: 1, solido: false, colision: "ninguna" });
    firmar(from, id);
    apuntar(from, { id, antes: null }, { lote });
    cupoGastado(from);
    return id;
  };
  escucharEmisor({ ...obra, emisores, ponerAltavoz });
  escucharHuecos({ ...obra, trasMapa: (id) => emisores.tras(id), hecho: (from, id, accion) => { emisores.tras(id, from); hecho(from, id, accion); } }); // a filled frame changes its scale
  escucharAsentar({ ...obra, emisores });

  escucharDeshacer({ ...obra, emisores, fuentes, mallaNo, efectivo, quien, viaDe, pilas, rehechos, autorDe, guardar, decirTuyos });
}, enMundo);

export default crearObjetos();