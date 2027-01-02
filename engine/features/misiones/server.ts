// misiones — server part (J5 + the J4 core). People (pnj) and quest things (misiones) come from the adventure's files
// and are put in the world with `at` (only near players get them, J9). Dialogue and quest progress are decided here:
// distances (api.within), step conditions and positions (api.position) are checked by this file, so a page can never
// complete a step by asking. Progress is kept per guest (I1) in the store (S4) and reaches only its owner.
// This file mounts the two parts and keeps the `misiones` one; the rest, by piece: estado.ts (the shared object),
// progreso.ts, sitios.ts, libro.ts, premios.ts, dialogo.ts and pnj.ts.
import { adoptarClaves, serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi, ServerPart } from "../../packages/feature/src/index.ts";
import { pnj as pnjDecl, misiones as misionesDecl } from "./feature.ts";
import { ACCIONES_MEDIA, ACCIONES_PAGINA, cargarAventura, corta, LIM } from "./formato.ts";
import type { AccionHace, Aventura, Fichero, Mision } from "./formato.ts";
import { IDIOMAS } from "../../packages/feature/src/idioma.ts";
import { leerCatalogo } from "../inventario/objeto.ts"; // Y3: the objeto@1 a `coge` step may hand over
import { abandonar, bloqueados, cogePendiente, evaluar, HECHAS_MAX, leerProgreso, llegaA, marcablesAhora, nodoInicial, registrar, seguir } from "./maquina.ts";
import type { Progreso } from "./maquina.ts";
import type { Issue } from "../../packages/core/src/index.ts";
import { esperando, proximaEspera } from "./maquina.ts"; // U14 (5): steps that wait
import { fotografiar, pasosFoto } from "./maquina.ts"; // P10: the step `foto`
import { FOTO_CADA_MS, FOTO_CAMARA_MAX_M, FOTO_OJO_M, poseInvalida } from "./foto.ts";
import type { PoseFoto } from "./foto.ts";
import type { Suceso } from "./maquina.ts";
import { sitiosDe, sobreSuelo, sueloAhora } from "./sitios.ts";
import { libroDe } from "./libro.ts";
import { premiosDe } from "./premios.ts";
import { dialogoDe } from "./dialogo.ts";
import { montarPnj } from "./pnj.ts";
import { progresoDe } from "./progreso.ts";
import { crearPractica } from "./practica.ts";
import { leerLogros } from "./logros.ts";
import { crearEvidencia } from "./evidencia.ts";
import type { Visto } from "./evidencia.ts";
import { crearEstado } from "./estado.ts";
import type { OpcionesMisiones, Poner } from "./estado.ts";
import { capaDeshecha, capaVacia, CARPETAS, ficherosDe, guardarCapa, leerCapa, LIM_CONTENIDO, siguienteCapa, textoContenido } from "./contenido.ts"; // A10-M3: what an outside AI writes, over the adventure's own files
import type { Capa, Carpeta } from "./contenido.ts";
import { CLASE_MIN, CLASE_PREFIJO, claveClase, filas as filasClase } from "./clase.ts"; // H2: the class totals per question, no names

/** Ticks between two «has it arrived?» checks of one player (4 = 0.2 s). Only players on a llega_a step are checked. */
export const LLEGADA_CADA = 4;
/** A conversation ends when the player walks this many metres beyond the person's radius. */
export const ALEJARSE_M = 4;
export { ANTES_CADA_MS } from "./progreso.ts";
export type { Frasear, OpcionesMisiones } from "./estado.ts";
export { LIBRO_HECHAS } from "./libro.ts";

/** One engine behind two features: [pnj, misiones]. `aventura` only for tests; the server reads AVENTURA_DIR. */
/** The seam QA mode uses to finish an adventure for a person (filled when the part is set up; see packages/server/src/qa-auto.ts). */
export type PuertaQA = { completar: (entity: number, mision: string) => void };
export function crearMisiones(o: OpcionesMisiones = {}): ServerPart[] {
  const puertaQA: PuertaQA = { completar: () => {} };
  const est = crearEstado(o); // everything the pieces share
  const { tx, ahora, enviadoSitio, rondas, progresos, claveDe, abiertos, escribiendo, llegadas, esperas, ultimaFoto, avisosAntes, cifradas } = est;
  const de = progresoDe(est);
  const { clave, prog, guardar, suyos, kx, revisarLlegadas, revisarEsperas, todaviaNo, avisarAntes, rechazarM } = de;
  const si = { ...de, ...sitiosDe(est, de) };
  const { esPersona, cerca, sitioPara } = si;
  const li = { ...si, ...libroDe(est, si) };
  const { enviarLibro, asentarYa } = li;
  const premios = premiosDe(est, li);
  let recuperar: ReturnType<typeof crearEvidencia>["recuperar"] = () => {};
  const pr = { ...li, ...premios, tomar: (...args: Parameters<typeof premios.tomar>) => {
    const [e, p, m] = args, nueva = !p.activas[m.id];
    const r = premios.tomar(...args);
    if (r.ok && nueva) recuperar(e, p, m.id);
    return r;
  } };
  const { tras, tomar, darTodas } = pr;
  let logros: ReturnType<typeof leerLogros> = [];
  let todas = o.todasAlEntrar === true; // entorno/misiones.json `todas_al_entrar`
  const di = { ...pr, ...dialogoDe(est, pr) };
  const { hablante, abrir, repetir, cerrar } = di;
  let cargada = false;
  // A10-M3: the adventure's own files (`base`, read once, never written) and, over them, what AIs wrote (`capa`, in the pnj store); null = it cannot be read
  let base: Record<Carpeta, Fichero[]> = { misiones: [], pnj: [], cosas: [], secuencias: [] }, capa: Capa | null = capaVacia();
  const bases = new Map<string, typeof base>(); // the same files with the words of each other language a page offers, read with them
  const juntar = (api: ServerApi, c: Capa, en: string = est.idioma) => {
    const suya = bases.get(en) ?? base, con = (k: Carpeta) => [...suya[k], ...ficherosDe(c, k)];
    const r = cargarAventura({ misiones: con("misiones"), pnj: con("pnj"), cosas: con("cosas"), secuencias: con("secuencias") }, { modelo: (sha) => api.activo(sha, "glb"), objetos: new Set(est.objetos.keys()), idioma: en });
    r.aventura.todasAlEntrar = todas;
    return r;
  };
  const cargar = (api: ServerApi) => {
    if (cargada) return;
    cargada = true;
    // The composition root creates this part before it knows which world will run.
    est.idioma = o.idioma ?? api.idiomaMundo ?? est.idioma;
    est.objetos = leerCatalogo(o.aventura?.objetos ?? api.aventura("objetos")).objetos; // its own problems are said by inventario, once
    for (const k of CARPETAS) base[k] = (o.aventura ? o.aventura[k] ?? [] : api.aventura(k));
    if (!o.aventura) for (const i of IDIOMAS) if (i !== est.idioma) bases.set(i, Object.fromEntries(CARPETAS.map((k) => [k, api.aventura(k, i)])) as typeof base);
    est.leerEn = (i) => juntar(api, capa ?? capaVacia(), i).aventura; // its issues are the ones already said about the adventure itself
    capa = leerCapa(api.store);
    if (!capa) api.log("aventura: lo que escribieron las IA está guardado pero no se puede leer; sigo sin ello y no lo toco");
    const r = juntar(api, capa ?? capaVacia());
    for (const i of r.issues) api.log(`aventura: ${i.path}: ${i.message}`);
    est.A = r.aventura;
    if (est.A.misiones.size + est.A.pnjs.size + est.A.cosas.size) api.log(`aventura: ${est.A.misiones.size} misiones, ${est.A.pnjs.size} personas, ${est.A.cosas.size} cosas${est.A.secuencias.size ? `, ${est.A.secuencias.size} secuencias` : ""}`);
  };

  /** A10-M3: swap the adventure in use for `nueva` while people play. What is the same in both keeps everything: its place in the state, the open
   * conversations and everybody's progress. A quest whose steps are others (or that is gone, or is new under an old id) starts from zero for all. */
  let oirEvidencia = (): void => {};
  let ponerCosas: Poner = () => {}, hayHace: boolean | null = null;
  const cambiarAventura = (nueva: Aventura) => {
    const vieja = est.A, igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const otros = (a: ReadonlyMap<string, unknown>, b: ReadonlyMap<string, unknown>) => new Set([...a.keys(), ...b.keys()].filter((id) => !igual(a.get(id), b.get(id))));
    const pasos = (m: Mision | undefined) => m?.pasos.map((s) => ({ ...s, texto: "" })); // a reworded step is the same step
    const pnjs = otros(vieja.pnjs, nueva.pnjs), cosas = otros(vieja.cosas, nueva.cosas), quests = new Set([...otros(vieja.misiones, nueva.misiones)].filter((id) => !igual(pasos(vieja.misiones.get(id)), pasos(nueva.misiones.get(id)))));
    for (const [e, d] of [...abiertos]) { const n = hablante(d.pnj); if (n && (esPersona(n) ? pnjs : cosas).has(n.id)) { escribiendo.delete(e); cerrar(e, n); } }
    for (const por of rondas.values()) for (const id of pnjs) por.delete(id);
    est.A = nueva; hayHace = null; cifradas.clear(); est.versiones.clear(); oirEvidencia();
    const suelo = sueloAhora(est.P!);
    for (const id of pnjs) if (!est.A.pnjs.has(id)) { est.P!.state.delete(id); est.P!.store.delete(`v:${id}`); for (const v of enviadoSitio.values()) v.delete(id); }
    for (const id of cosas) if (!est.A.cosas.has(id)) est.M!.state.delete(id);
    est.ponerPnjs(suelo, pnjs); ponerCosas(suelo, cosas);
    /** Take out of one person's progress what no longer exists; true = something was there. */
    const olvidar = (p: Progreso): boolean => {
      const antes = JSON.stringify(p);
      for (const id of quests) { abandonar(p, id); delete p.cuenta?.[id]; delete p.evaluaciones?.[id]; }
      p.hechas = p.hechas.filter((id) => !quests.has(id));
      if (p.marcados) p.marcados = p.marcados.filter((id) => est.A.cosas.has(id) || !vieja.cosas.has(id));
      return JSON.stringify(p) !== antes;
    };
    if (quests.size || cosas.size) {
      for (const [k, p] of progresos) if (olvidar(p) && k.startsWith("g:")) est.M!.store.set(`p:${k.slice(2)}`, p);
      for (const k of est.M!.store.keys()) { if (!k.startsWith("p:") || progresos.has(`g:${k.slice(2)}`)) continue; const p = leerProgreso(est.M!.store.get(k)); if (olvidar(p)) est.M!.store.set(k, p); }
      for (const id of quests) est.M!.store.delete(claveClase(id));
    }
    for (const e of est.M!.players()) if (est.practicas.delete(e)) est.M!.emit("practica", { mision: "", paso: -1, hecha: false }, { to: e }); // the steps may be others now
    for (const e of est.M!.players()) { clave(e); enviarLibro(e, true); revisarLlegadas(e); revisarEsperas(e); }
  };

  const pnjPart = serverPart(pnjDecl, (api) => {
    est.P = api;
    cargar(api);
    montarPnj(est, di, api);
  });

  const misionesPart = serverPart(misionesDecl, (api) => {
    est.M = api;
    cargar(api);
    // outside the practised place? The same verdict as a real arrival (maquina.ts llegaA), asked without touching progress
    const practice = crearPractica(est, api, prog, (e, x) => {
      const pos = api.position(e), s = est.A.misiones.get(x.mision)?.pasos[x.paso];
      return !!pos && !!s && !llegaA(s, pos);
    });
    ponerCosas = (suelo, solo) => {
      for (const c of est.A.cosas.values()) {
        if (solo && !solo.has(c.id)) continue;
        api.state.set(c.id, { nombre: c.nombre, descripcion: c.descripcion, x: c.posicion.x, z: c.posicion.z, radio: c.radio, aviso: c.aviso, modelo: c.apariencia.modelo, escala: c.apariencia.escala, y: sobreSuelo(suelo, c), color: c.apariencia.color, modeloUsada: c.apariencia.usada?.modelo ?? "", escalaUsada: c.apariencia.usada?.escala ?? c.apariencia.escala, dialogo: !!c.dialogo, ...(c.marcable ? { marcable: true, mox: c.marcable.offset.x, moy: c.marcable.offset.y, moz: c.marcable.offset.z } : {}) }, { at: { x: c.posicion.x, z: c.posicion.z }, textos: (i) => { const s = est.enIdioma(i).cosas.get(c.id); return s && { nombre: s.nombre, descripcion: s.descripcion, aviso: s.aviso }; } }); // U14 (6): the used look travels with it; each page picks by its own book
      }
    };
    let claveC = sueloAhora(api).clave;
    ponerCosas(sueloAhora(api));
    api.onTick(() => { const su = sueloAhora(api); if (su.clave === claveC) return; claveC = su.clave; ponerCosas(su); });
    api.onPersona({ olvidar: (id) => {
      progresos.delete(`g:${id}`);
      est.informes.olvidar(id);
      for (const k of api.store.keys()) if (k.startsWith("c:") && (api.store.get(k) as { jugador?: unknown } | undefined)?.jugador === id) api.store.delete(k); // a long mission id cuts the person's out of the key
    } });
    api.onAdoptar((invitado, sub) => { // identidad/i1: the generic move (paso: the more advanced; hechas: the union; grants once); the memory copy follows
      adoptarClaves(api.store, invitado, sub);
      est.informes.adoptar(invitado, sub);
      progresos.delete(`g:${invitado}`); if (progresos.has(`g:${sub}`)) progresos.set(`g:${sub}`, leerProgreso(api.store.get(`p:${sub}`)));
    });
    api.onIdentify((e) => {
      const antes = claveDe.get(e);
      if (antes?.startsWith("e")) progresos.delete(antes); // what it did before saying who it is is not kept
      const current = clave(e);
      if (antes && antes !== current) evidencia.irse(e); // no discovery follows a connection into another book
      practice.stop(e); // another book now
      darTodas(e, prog(e));
      enviarLibro(e, true);
      revisarLlegadas(e);
      revisarEsperas(e); // U14 (5): a wait saved with the progress keeps counting across a reconnection
    });
    api.onLeave((e) => {
      const k = claveDe.get(e);
      evidencia.irse(e);
      if (k) est.informes.irse(k);
      claveDe.delete(e); est.practicas.delete(e); llegadas.delete(e); esperas.delete(e); avisosAntes.delete(e); enviadoSitio.delete(e); ultimaFoto.delete(e);
      if (k && ![...claveDe.values()].includes(k)) { progresos.delete(k); rondas.delete(k); } // saved in the store already
    });
    // T1: step `hace`. Nothing here runs per tick: a builder's action reaches us as an event another piece already emits
    // (objetos `hizo`, disparadores `hizo` and `senal`; only the author's entity counts) and is turned into a Suceso; the
    // three actions only the page sees come in as the intent `hace`. No permission to build = none of these counts.
    // What anybody does in the world (move, press, take, throw, shoot) needs no permission: evidencia.ts.
    const evidencia = crearEvidencia(est, api, { prog, suyos, asentarYa, tras }, logros);
    oirEvidencia = evidencia.oir; recuperar = evidencia.recuperar;
    const conHace = () => logros.length > 0 || (hayHace ??= [...est.A.misiones.values()].some((m) => m.pasos.some((s) => s.tipo === "hace")));
    const hizo = (e: number, ...hechos: Visto[]) => { // one action per event: the first the quest asks for (a drag that moves and scales completes one step, not two)
      if (conHace() && api.puede(e, "construir")) evidencia.anotar(e, ...hechos);
    };
    api.listen("objetos", "hizo", (m) => {
      if (!conHace()) return;
      const e = Number(m.quien), accion = String(m.accion), id = String(m.id);
      if (accion === "colocar") {
        const object = api.estadoDe("objetos").get(id);
        const media = object?.tipo === "sonido" || object?.tipo === "video";
        return void hizo(e, media
          ? { accion: "coloca", tambien: object.tipo === "sonido" ? "crea_sonido" : "crea_video", cual: id }
          : { accion: "coloca", modelo: String(object?.modelo ?? "") });
      }
      if (!["confirma_directo", "emite_confirmado", "inicia_directo"].includes(accion) && (ACCIONES_MEDIA as readonly string[]).includes(accion)) return void hizo(e, { accion: accion as AccionHace, cual: id });
      if (accion === "mover") {
        const cambios: Visto[] = (["mueve", "gira", "escala"] as const).filter(k => m[k] === true).map(accion => ({ accion }));
        if (m.escala === true && api.estadoDe("objetos").get(id)?.tipo === "video") cambios.push({ accion: "tamano_video", cual: id });
        return void hizo(e, ...cambios);
      }
      if (accion === "girar") return void hizo(e, { accion: "gira" });
      if (accion === "ajustar" && m.oculto === true) return void hizo(e, { accion: "oculta" });
      if (accion === "borrar") return void hizo(e, { accion: "borra" });
    });
    api.listen("disparadores", "hizo", (m) => hizo(Number(m.quien), { accion: String(m.accion) === "creado" ? "crea_cable" : String(m.accion) === "editado" ? "edita_cable" : "borra_cable", disparador: String(m.disparador) }));
    api.listen("disparadores", "senal", (m) => { if (m.persona === true) hizo(Number(m.quien), { accion: "dispara_cable", disparador: String(m.disparador) }); });
    api.onPrimeraClave?.((e, key) => {
      if (conHace()) evidencia.anotar(e, { accion: "inicia_directo", cual: key });
    });
    api.on("confirmarDirecto", (e, msg) => {
      if (!conHace()) return;
      const r = api.confirmarRecepcion?.(e, Number(msg.emision));
      if (!r) return;
      evidencia.anotar(e, { accion: "confirma_directo", cual: r.key });
      if (r.emisor !== undefined) evidencia.anotar(r.emisor, { accion: "emite_confirmado", cual: r.key });
    });
    api.on("hace", (e, msg) => {
      const accion = String(msg.accion);
      if (!(ACCIONES_PAGINA as readonly string[]).includes(accion)) return rechazarM(e, tx(e, "solo_servidor"));
      hizo(e, { accion: accion as AccionHace });
    });
    // D-041 historia 4: the cable's receiver `da_paso` names a mission and a step and jumps straight there (taking the
    // quest first if `quien` did not have it), unlike the natural play path above: the world's own file asked for
    // it, so no door, no person and no distance are checked. Never goes backwards; a mission already done is left as is.
    api.listen("disparadores", "accion", (m) => {
      if (m.accion !== "da_paso") return false;
      const mis = est.A.misiones.get(String(m.mision));
      const e = Number(m.quien);
      if (!mis) { api.log(`[disparadores→misiones] el cable pide da_paso de «${String(m.mision).slice(0, 32)}» y no existe esa misión`); return true; }
      saltarA(e, mis, Math.round(Number(m.paso)), "disparadores→misiones");
      return true;
    });
    // QA mode (packages/server/src/qa-auto.ts): when every step of a QA adventure is done — seen by the server or answered by the tester —
    // the server calls this seam (`completarQA`, on the returned part): the same jump as `da_paso`, to the end. Without QA mode nobody calls it.
    puertaQA.completar = (e, id) => { const mis = est.A.misiones.get(id); if (mis) saltarA(e, mis, mis.pasos.length, "qa-auto→misiones"); };
    function saltarA(e: number, mis: Mision, paso: number, de: string): void {
      let p = prog(e);
      if (!p.activas[mis.id] && !p.hechas.includes(mis.id)) {
        const r = tomar(e, p, mis);
        if (!r.ok) { api.log(`[${de}] no se pudo darle «${mis.id}» a e${e}: ${r.motivo}`); return; }
        p = prog(e); // tomar saved it; re-read so `act` below sees the just-accepted quest
      }
      const act = p.activas[mis.id];
      if (!act) return; // already finished: nothing to jump to
      const destino = Math.max(0, Math.min(paso, mis.pasos.length));
      if (destino <= act.paso) return; // only forward
      act.paso = destino; act.hechos = [];
      const completada = destino >= mis.pasos.length;
      if (completada) {
        evaluar(p, mis, act, ahora()); // P13: the card of a quest with `evaluacion` (the block times it did not see are left out)
        delete p.activas[mis.id];
        if (!p.hechas.includes(mis.id)) p.hechas.push(mis.id);
        if (p.hechas.length > HECHAS_MAX) p.hechas.splice(0, p.hechas.length - HECHAS_MAX);
        if (p.seguida === mis.id) p.seguida = Object.keys(p.activas)[0] ?? "";
      }
      tras(e, p, [{ mision: mis.id, paso: destino - 1, completada }]);
    }
    // A10-M3: an outside AI writes people, quests and things. It sends the package in pieces (`contenidoTrozo`) and then says what to do with it. The
    // server decides: the same permission as building (with a request open, `api.puede` answers for the person too), only what is well formed as a
    // WHOLE, never over the adventure's own files, and saved before anybody sees it. Every no says why and changes nothing.
    const llegando = new Map<number, { op: number; trozos: string[] }>();
    api.onLeave((e) => { llegando.delete(e); });
    api.on("contenidoTrozo", (e, msg) => {
      const op = Number(msg.op);
      let x = llegando.get(e);
      if (!x || x.op !== op) llegando.set(e, (x = { op, trozos: [] }));
      x.trozos[Number(msg.n)] = String(msg.texto);
    });
    api.on("contenido", (e, msg) => {
      const op = Number(msg.op), accion = String(msg.accion), n = Number(msg.trozos), x = llegando.get(e), quien = api.who(e)?.id ?? "", ia = quien.startsWith("ia-");
      const idioma = est.idioma;
      const di = (clave: string, vars?: Record<string, string | number>) => corta(textoContenido(idioma, clave, vars), 160);
      llegando.delete(e);
      const responder = (ok: boolean, motivo: string, datos: { problemas?: Issue[]; cambiados?: string[] } = {}) => {
        const ps = datos.problemas ?? [], dato = JSON.stringify({ cambiados: datos.cambiados ?? [], total: ps.length, problemas: ps.slice(0, LIM_CONTENIDO.problemas).map((i) => ({ ruta: corta(i.path, 160), arreglo: corta(i.message, 400) })),
          ...(accion === "ver" && ok ? { escritos: Object.entries(capa!.ficheros).map(([ruta, f]) => ({ ruta, tuyo: f.de === quien })), delMundo: CARPETAS.flatMap((k) => base[k].map((f) => f.fichero)).filter((f) => f.endsWith(".json")).slice(0, 200) } : {}) });
        const partes: string[] = [""];
        for (const ch of dato) { if (partes.at(-1)!.length >= 128) partes.push(""); partes[partes.length - 1] += ch; } // 128 letters are never over the 512 bytes of a piece
        partes.slice(0, 255).forEach((texto, i) => api.emit("contenidoTexto", { op, n: i, texto }, { to: e }));
        api.emit("contenidoDicho", { op, accion, ok, motivo, partes: Math.min(255, partes.length) }, { to: e });
      };
      const dirige = !ia && accion === "deshacer" && api.puede(e, "dirigir"); // whoever directs the world takes back the last change of any AI
      if (!ia && !dirige) return responder(false, di("solo_ia"));
      if (!dirige && !api.puede(e, "construir")) return responder(false, di("no_construye"));
      if (!capa || !est.P) return responder(false, di("capa_rota"));
      if (accion === "ver") return responder(true, "");
      let sale: { capa: Capa; rutas: string[] };
      if (accion === "deshacer") {
        const r = capaDeshecha(capa, dirige ? null : quien);
        if ("motivo" in r) return responder(false, di(r.motivo, { ruta: r.ruta ?? "" }));
        sale = r;
      } else {
        const trozos = x?.op === op ? x.trozos : [];
        if (trozos.length !== n || n < 1 || Array.from(trozos).includes(undefined as never)) return responder(false, di("faltan_trozos"));
        const r = siguienteCapa(capa, trozos.join(""), { de: quien, ajeno: api.puede(e, "construir-ajeno"), cuando: new Date(ahora()).toISOString(), idioma, rutas: new Set(CARPETAS.flatMap((k) => base[k].map((f) => f.fichero))), misiones: new Set(juntar(api, capaVacia()).aventura.misiones.keys()), modelo: (sha) => api.activo(sha, "glb") });
        if ("problemas" in r) return responder(false, di("con_problemas", { n: r.problemas.length }), { problemas: r.problemas });
        sale = r;
      }
      // the whole adventure as it would be, by the reader every adventure goes through: a problem it did not have before = nothing is done
      const texto = (i: Issue) => `${i.path}: ${i.message}`, habia = new Set(juntar(api, capa).issues.map(texto)), queda = juntar(api, sale.capa), nuevos = queda.issues.filter((i) => !habia.has(texto(i)));
      if (nuevos.length) return responder(false, di("con_problemas", { n: nuevos.length }), { problemas: nuevos });
      if (accion === "validar" || !sale.rutas.length) return responder(true, "", { cambiados: sale.rutas });
      if (!guardarCapa(est.P.store, sale.capa)) return responder(false, di("no_guardado"));
      capa = sale.capa;
      cambiarAventura(queda.aventura);
      api.log(`aventura: ${quien.startsWith("ia-") ? quien : "quien dirige"} ${accion === "aplicar" ? "escribe" : "deshace"} ${sale.rutas.join(", ")}`);
      responder(true, "", { cambiados: sale.rutas });
    });
    api.on("aceptar", (e, msg) => {
      const m = est.A.misiones.get(String(msg.mision));
      if (!m) return rechazarM(e, tx(e, "mision_no_hay"));
      const dadores = est.A.dadores.get(m.id) ?? [];
      if (!dadores.some((id) => { const n = est.A.pnjs.get(id); return !!est.P && !!n && cerca(est.P, e, n); })) return rechazarM(e, tx(e, "mision_la_da", { quien: dadores.map((id) => est.para(e).pnjs.get(id)?.nombre ?? id).join(tx(e, "o")) || tx(e, "alguien_ausente") }));
      const r = tomar(e, prog(e), m);
      if (!r.ok) rechazarM(e, r.motivo);
    });
    api.on("abandonar", (e, msg) => {
      const p = prog(e), id = String(msg.mision);
      if (!abandonar(p, id)) return rechazarM(e, tx(e, "no_activa"));
      if (est.practicas.get(e)?.mision === id) practice.stop(e);
      guardar(e, p);
      api.hecho("aventura.abandonada", { aventura: id }); // MIS-248
      for (const x of suyos(e)) api.emit("aviso", { texto: corta(tx(x, "dejaste", { titulo: est.para(x).misiones.get(id)?.titulo ?? id }), 160) }, { to: x });
      enviarLibro(e);
      revisarLlegadas(e);
      revisarEsperas(e);
    });
    api.on("seguir", (e, msg) => {
      const p = prog(e), id = String(msg.mision);
      if (!seguir(p, id)) return rechazarM(e, tx(e, "solo_seguir"));
      guardar(e, p);
      enviarLibro(e);
    });
    // The page says which language it reads (Settings → Language). Only words change, only for this connection: its book, the state it has and the open
    // conversation go again. Nothing is saved, no step is looked at and nobody else hears of it.
    api.on("idioma", (e, msg) => {
      const i = String(msg.idioma);
      if (i === est.idiomaDe(e)) return;
      api.ponerIdioma(e, i);
      if (!claveDe.has(e)) return; // its book has not gone out yet: it will, in this language
      enviarLibro(e, true, true);
      repetir(e);
    });
    api.on("practicar", (e, msg) => {
      asentarYa(e, prog(e), true);
      const no = practice.start(e, String(msg.mision), Number(msg.paso));
      if (no) rechazarM(e, tx(e, no));
    });
    // P10: step `foto`. The page says WHERE its camera was and which way it looked when the photo was taken; the server decides. The camera
    // must be within the photo mode's leash of where the SERVER has the player (never its own word), at most one photo a second is looked
    // at, and a wall between the player's eye and the corner (the world's collision mesh: api.rayo) hides it. Outside a block with a
    // `foto` step to do, a photo counts for nothing and says nothing.
    api.on("foto", (e, msg) => {
      const p = prog(e);
      asentarYa(e, p, true);
      if (!pasosFoto(p, est.A, ahora()).length) return;
      const t = ahora(), ultima = ultimaFoto.get(e);
      if (ultima !== undefined && t - ultima < FOTO_CADA_MS) return rechazarM(e, tx(e, "foto_espera"));
      ultimaFoto.set(e, t);
      const pose: PoseFoto = { x: Number(msg.x), y: Number(msg.y), z: Number(msg.z), fx: Number(msg.fx), fy: Number(msg.fy), fz: Number(msg.fz), fov: Number(msg.fov), aspecto: Number(msg.aspecto) };
      const mal = poseInvalida(pose);
      if (mal) return rechazarM(e, tx(e, mal));
      const yo = api.position(e);
      if (!yo) return;
      const ojo = { x: yo.x, y: yo.y + FOTO_OJO_M, z: yo.z };
      if (Math.hypot(pose.x - ojo.x, pose.y - ojo.y, pose.z - ojo.z) > FOTO_CAMARA_MAX_M) return rechazarM(e, tx(e, "foto_lejos"));
      const r = fotografiar(p, est.A, pose, t, (o) => {
        const dir = { x: o.x - ojo.x, y: o.y - ojo.y, z: o.z - ojo.z }, d = Math.hypot(dir.x, dir.y, dir.z);
        if (d <= o.radio) return false; // the player's eye is inside the corner
        const golpe = api.rayo(e, dir, d); // null = a clear line, no mesh in this world, or no budget left (RAYO_RATE): nothing to hide it
        return !!golpe && golpe.distancia < d - o.radio; // a wall inside the sphere (a window in its wall) does not hide it
      });
      if (r.hechos.length) tras(e, p, r.hechos);
      else if (r.erroneas.length) { guardar(e, p); enviarLibro(e); } // the counter changed: the page's libro()[i].cuenta follows (it says nothing else)
    });
    // H2: the class totals per question, for whoever may direct the world (the same permission as features/director: `api.puede(e, "dirigir")`). Anonymous:
    // the stored totals have no person in them, and the rule «pocos datos» (clase.ts CLASE_MIN) keeps a class of one or two from showing anyone.
    api.on("resultadosClase", (e) => {
      if (!api.puede(e, "dirigir")) return rechazarM(e, tx(e, "no_puedes_dirigir"));
      const fs = filasClase(est.para(e).misiones.values(), (id) => api.store.get(claveClase(id)));
      api.emit("clase", { preguntas: fs.length, minimo: CLASE_MIN }, { to: e });
      fs.forEach((f, n) => api.emit("claseFila", { mision: f.mision, n, titulo: corta(f.titulo, LIM.titulo), paso: f.paso, tema: f.tema, pocos: f.pocos, respondidas: f.respondidas, primera: f.a_la_primera, fallos: f.fallos }, { to: e }));
    });
    api.on("reiniciarClase", (e) => {
      if (!api.puede(e, "dirigir")) return rechazarM(e, tx(e, "no_puedes_dirigir"));
      for (const k of api.store.keys()) if (k.startsWith(CLASE_PREFIJO)) api.store.delete(k); // every quest's totals, also those of a quest the world no longer has
      api.log("[misiones] los totales de la clase vuelven a cero"); // no name: who did it is not kept either
      api.emit("claseCero", {}, { to: e });
    });
    api.on("informeTodos", (e, msg) => {
      if (!api.puede(e, "dirigir")) return rechazarM(e, tx(e, "solo_dirige_informes"));
      for (const x of api.players()) if (claveDe.has(x)) li.actualizarInforme(x); // refresh names and progress without resending anyone's book
      const partes = est.informes.trozos(new Date(ahora()).toISOString(), { de: est.A, a: est.para(e), language: est.idiomaDe(e) }).slice(0, 65535);
      partes.forEach((texto, n) => api.emit("informeTrozo", { n, total: partes.length, texto, pedido: Number(msg.pedido) }, { to: e }));
    });
    // Reported by the page: untrusted, kept in memory for the director's report only.
    api.on("equipo", (e, msg) => {
      prog(e);
      est.informes.equipo(claveDe.get(e)!, api.who(e)?.nombre ?? `Robot ${e}`, { navegador: String(msg.navegador), aparato: String(msg.aparato), pantalla: String(msg.pantalla), fps_medios: Number(msg.fps), motor: String(msg.motor), errores_consola: String(msg.errores) });
    });
    api.on("nota", (e, msg) => {
      if (!est.A.misiones.has(String(msg.mision))) return;
      prog(e);
      est.informes.nota(claveDe.get(e)!, api.who(e)?.nombre ?? `Robot ${e}`, String(msg.mision), String(msg.texto));
    });
    api.on("usar", (e, msg) => {
      const c = est.A.cosas.get(String(msg.cosa));
      if (!c) return rechazarM(e, tx(e, "nada_asi"));
      if (!api.within(e, c.id)) return rechazarM(e, tx(e, "acercate_mas", { nombre: est.nombreDe(e, c) }));
      const p = prog(e), x: Suceso = { tipo: "usa", cosa: c.id, ahora: ahora() };
      asentarYa(e, p, true);
      const marcando = !!c.marcable && marcablesAhora(p, est.A, ahora()).includes(c.id); // P4: a marca step is to do: this thing opens its card to mark it
      if (!c.dialogo && !marcando && !registrar(structuredClone(p), est.A, x).length && practice.used(e, c.id)) return; // no real step wants it: the practice does
      if ((c.dialogo || marcando) && !cogePendiente(p, est.A, c.id)) { // P3: inspecting — a thing with a conversation opens it (picking it up, when a coge step asks, stays as it was)
        const nodo = c.dialogo ? nodoInicial({ dialogo: c.dialogo }, p, est.A) : null;
        if (nodo === null && !marcando) return rechazarM(e, tx(e, "nada_inspeccionar", { nombre: est.nombreDe(e, c) }));
        return abrir(e, c, nodo ?? "");
      }
      const h = registrar(p, est.A, x);
      if (!h.length) { // U14 (5): too early; P3: or it comes after an earlier step (its `antes`, once in a while)
        const w = esperando(p, est.A, x);
        if (w) return rechazarM(e, todaviaNo(e, w));
        const antes = bloqueados(p, est.para(e), x);
        if (antes.length) { avisarAntes(e, antes); return; }
        const later = bloqueados(p, est.para(e), x, (texto) => tx(e, "antes_toca", { texto }))[0]; // locked, with no written `antes`: still say why
        return rechazarM(e, later ? later.antes : tx(e, "no_hace_falta", { nombre: est.nombreDe(e, c) }));
      }
      tras(e, p, h);
    });
    // cheap per tick: only players on a llega_a step, each one every LLEGADA_CADA ticks; open conversations likewise;
    // U14 (5): and the connections with a wait, whose book (with its marks) goes again once, when the wait ends
    api.onTick((t) => {
      evidencia.tick(t);
      for (const e of est.practicas.keys()) if ((e + t) % LLEGADA_CADA === 0) practice.walk(e);
      for (const e of llegadas) {
        if ((e + t) % LLEGADA_CADA !== 0) continue;
        const pos = api.position(e);
        if (!pos) continue;
        const llega: Suceso = { tipo: "llega", x: pos.x, z: pos.z, y: pos.y, ahora: ahora() }; // y: a llega_a with a height asks for the right floor
        const p = prog(e), h = registrar(p, est.A, llega);
        if (h.length) tras(e, p, h);
        else { // P3: standing where a later step wants you, too early (not while you are practising exactly that one)
          const x = est.practicas.get(e);
          avisarAntes(e, bloqueados(p, est.para(e), llega).filter((b) => b.mision !== x?.mision || b.paso !== x.paso));
        }
      }
      if (esperas.size && t % LLEGADA_CADA === 0) {
        const ya = ahora();
        for (const [e, vence] of esperas) {
          if (ya < vence) continue;
          if (!asentarYa(e, prog(e), false)) enviarLibro(e, true); // a finished grupo moves on (the book goes to every tab); else this connection only: each of the player's tabs has its own entry
          const otra = proximaEspera(prog(e), est.A, ya);
          if (otra === null) esperas.delete(e); else esperas.set(e, otra);
        }
      }
      for (const [e, d] of abiertos) {
        if ((e + t) % LLEGADA_CADA !== 0) continue;
        const n = hablante(d.pnj), pos = api.position(e), st = n ? (esPersona(n) && n.posiciones.length ? sitioPara(sueloAhora(api), n, prog(e), kx(e)) : n.posicion) : null; // P2: where this player finds it (P16: on her round, where she stands, which is still while you talk)
        if (n && st && pos && (pos.x - st.x) ** 2 + (pos.z - st.z) ** 2 <= (n.radio + ALEJARSE_M) ** 2) continue;
        if (n) cerrar(e, n); else abiertos.delete(e);
      }
    });
  }, {
    files: ["misiones.json", "logros.json"],
    load: (w) => { // `{ todas_al_entrar: true }`; no file = quests are taken from people, as always
      const v = w.read("misiones.json") as { todas_al_entrar?: unknown } | null | undefined, x = v?.todas_al_entrar;
      if (x !== undefined && typeof x !== "boolean") w.log("[mundo] misiones.json: todas_al_entrar: debe ser true o false");
      if (v !== undefined && v !== null && (typeof v !== "object" || Array.isArray(v))) w.log("[mundo] misiones.json: debe ser un objeto, p. ej. { \"todas_al_entrar\": true }");
      logros = leerLogros(w.read("logros.json"), msg => w.log(msg));
      todas = x === true;
      const r = (v as { recomendada?: unknown } | null | undefined)?.recomendada;
      if (r !== undefined && typeof r !== "string") w.log("[mundo] misiones.json: recomendada: debe ser el id de una aventura");
      est.recomendada = typeof r === "string" ? r : "";
      return undefined; // the same two parts: they share one state
    },
  });

  return [pnjPart, Object.assign(misionesPart, { puertaQA })];
}

export default crearMisiones();
