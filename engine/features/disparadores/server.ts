// disparadores — server part (v1, D-041). The server owns the cable: it reads the world's triggers (already checked
// line by line by `leerDisparadores`), watches who enters each zone every tick, checks the reach of each press
// (api.within), counts cooldowns in ticks and «one use only», tells whoever is near (`disparado`) and emits one
// server-only `accion` per receiver so the owning feature acts (`api.listen("disparadores", "accion", …)`). No page decides.
// The file format is esquema.ts, live editing edicion.ts, «Decirlo» decir.ts, signals senales.ts, signatures autoria.ts.
import { serverPart, SUCESOS_APP } from "../../packages/feature/src/index.ts";
import type { Atadura, EnlaceApps, Msg, ParteConApps, ServerApi, WorldPart } from "../../packages/feature/src/index.ts";
import { disparadores, CERCA_M, DISPARADORES_MAX, TICK_HZ } from "./feature.ts";
import type { Tipo } from "./feature.ts";
import type { OpcionesDecir } from "./cable-decir.ts";
import { FRASES, idiomaDe } from "./cable-frase.ts";
import { IDIOMA_DISPARADORES, textoDisparadores } from "./textos.ts";
import { enPartes, ensayar } from "./probar.ts";
import { leerDisparador, leerDisparadores, serializarDisparador, serializarDisparadores } from "./esquema.ts";
import type { Disparador, Receptor } from "./esquema.ts";
import { crearAutoria } from "./autoria.ts";
import { montarEdicion } from "./edicion.ts";
import { montarDecir } from "./decir.ts";
import { montarSenales } from "./senales.ts";
import type { FuenteSenal } from "./senales.ts";
import { sonidosParaCable } from "../sonido/server.ts";
import { cortar } from "../valores.ts";
export { cortar };
export type { OpcionesDecir, PensarCable } from "./cable-decir.ts";
export { ID_RE, leerReceptor, leerDisparador, leerDisparadores, serializarDisparador, serializarDisparadores } from "./esquema.ts";
export type { Disparador, Receptor } from "./esquema.ts";
export { MOTIVO_SIN_IA } from "./decir.ts";
export { SENAL_PROFUNDIDAD } from "./senales.ts";
export type { FuenteSenal } from "./senales.ts";

/** What needs a real person to act on: when a zone empties because someone disconnected there is nobody to teleport or to ask. */
const DE_PERSONA: readonly string[] = ["teletransporta", "vuelve_a_seguro", "abre_enlace", "da_paso", "da_aspecto"];
/** Which feature events fire named signals: `feature.evento` carries the signal's name in `campo` (and, if it has one, `quien`). A new
 * piece that wants to drive the cable adds ONE line here (docs/extender/mision-senal.md). */
export const FUENTES_SENAL: readonly FuenteSenal[] = [
  { feature: "cerradura", evento: "abierta", campo: "evento" },
  { feature: "movedores", evento: "llegada", campo: "evento" },
  { feature: "misiones", evento: "senal", campo: "evento" },
  { feature: "clave", evento: "senal", campo: "senal" },
  { feature: "lectura", evento: "leido", campo: "evento" },
  { feature: "video", evento: "senal", campo: "evento" },
];

const enMundo: WorldPart = {
  files: ["disparadores.json"],
  load: (w) => {
    // D-041, the cable; none = no trigger. Each bad line is left out with its reason.
    const crudo = w.read("disparadores.json"), leido = crudo === undefined ? null : leerDisparadores(crudo);
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] disparadores.json: ${pr}`);
    // Historia D: the sounds a cable may play are the house catalogue's
    const extra = w.services.decir as Omit<OpcionesDecir, "sonidos"> | undefined, decir: OpcionesDecir = { pensar: null, ...extra, sonidos: sonidosParaCable() };
    // A world folder WITHOUT the file still gets a writer: the first cable made live creates it (`nuevo`: it never overwrites one that
    // appeared or was broken); later writes rename over it. Without a file the piece starts empty, like the house one.
    const { escribir } = w.io;
    let escrito = crudo !== undefined;
    const guardar = escribir ? (ds: Parameters<typeof serializarDisparadores>[0]) => { escribir("disparadores.json", serializarDisparadores(ds), { nuevo: !escrito }); escrito = true; } : undefined;
    return leido || guardar || extra?.pensar || w.language !== undefined ? crearDisparadores({ disparadores: leido?.disparadores, escribir: guardar, decir, idioma: w.language }) : undefined;
  },
};
/** A10-M1: what a script may hear is part of this catalogue; a name that is not in it does not compile. */
const SUCESOS_DE_APP: readonly Tipo[] = SUCESOS_APP;

export const crearDisparadores = (opts: { disparadores?: Disparador[]; escribir?: (disparadores: Disparador[]) => void; decir?: OpcionesDecir; /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string; /** more feature events that fire named signals, on top of FUENTES_SENAL (for a composition root or a test) */ fuentes?: FuenteSenal[] } = {}): ParteConApps => {
  // A10-M1: the door of the apps' scripts. `alDisparar` stays null in a world with no scripts: a firing then costs one comparison, a tick nothing.
  let alDisparar: Parameters<EnlaceApps["conectar"]>[0] | null = null;
  let puente: Pick<EnlaceApps, "senal" | "hacer"> | null = null;
  const salto = { largo: 0, deApp: false }; // while a script's request runs: how long its chain is, and that it was a script
  const SIN_CABLE = "el cable del mundo todavía no está listo; hazlo al recibir un suceso";
  const apps: EnlaceApps = { conectar: (fn) => { alDisparar = fn; }, senal: (a, e, s) => puente ? puente.senal(a, e, s) : SIN_CABLE, hacer: (v, d, s) => puente ? puente.hacer(v, d, s) : SIN_CABLE };
  const part = serverPart(disparadores, (api: ServerApi) => {
  const lang = opts.idioma ?? IDIOMA_DISPARADORES;
  const tx = (clave: string, vars?: Record<string, string | number>) => textoDisparadores(lang, clave, vars);
  const candado = FRASES[idiomaDe(lang)]["nota.candado"];
  const lista = new Map<string, Disparador>();
  const listos = new Map<string, number>();        // trigger → tick at which its cooldown ends
  const dentro = new Map<string, Set<number>>();   // zone → who is inside now
  const agotados = new Set<string>();
  const porSenal = new Map<string, Disparador[]>(); // D-041 h5: senal name → the «senal» triggers that listen for it
  /** Put one (already validated) trigger in the world: its state, its zone set, its senal index. False = the schema refused it. */
  const montar = (d: Disparador): boolean => {
    const v: Msg = { nombre: d.nombre, tipo: d.tipo, x: d.x, y: d.y, z: d.z, radio: d.radio, alcance: d.activa === false ? 0 : d.alcance, frase: d.frase, senal: d.senal, cooldown: d.cooldown, unSoloUso: d.unSoloUso, usos: 0, enEspera: false, agotado: false, receptores: JSON.stringify(d.receptores), alSalir: JSON.stringify(d.alSalir), bloqueada: d.bloqueada === true, activa: d.activa !== false, invisible: d.invisible === true };
    if (!api.state.set(d.id, v, { at: { x: d.x, z: d.z } })) return false;
    lista.set(d.id, d);
    if (d.tipo === "zona" && d.activa !== false) dentro.set(d.id, new Set());
    if (d.tipo === "senal") porSenal.set(d.senal, [...(porSenal.get(d.senal) ?? []), d]);
    return true;
  };
  for (const d of opts.disparadores ?? []) if (!montar(d)) api.log(`disparadores: «${d.id}» no cabe en el esquema y no se pone`);
  if (lista.size) api.log(`disparadores: ${lista.size} disparador(es)`);
  /** Take a trigger out of the server's own tables (not its state): used by delete and by edit. */
  const desmontar = (d: Disparador) => {
    lista.delete(d.id); listos.delete(d.id); dentro.delete(d.id); agotados.delete(d.id);
    if (d.tipo === "senal") { const resto = (porSenal.get(d.senal) ?? []).filter((x) => x.id !== d.id); if (resto.length) porSenal.set(d.senal, resto); else porSenal.delete(d.senal); }
  };
  /** Rewrite disparadores.json from memory (when the world has a writer); a failure is logged, never thrown. */
  const guardar = (id: string) => {
    try { opts.escribir?.(Array.from(lista.values())); }
    catch (err) { api.log(`«${id}»: el cambio se aplicó pero no pude escribir disparadores.json: ${(err as Error).message}`); }
  };

  const nombreDe = (e: number) => cortar(api.who(e)?.nombre ?? tx("persona_n", { n: e }), 40) || tx("persona_n", { n: e });
  const poner = (d: Disparador, cambio: Msg) => { const v = api.state.get(d.id); if (v) api.state.set(d.id, { ...v, ...cambio }, { at: { x: d.x, z: d.z } }); };

  /** Fire a trigger for `quien` (null = nobody; pages get 0). Returns false (and tells a presser why) when it may not fire now. */
  const disparar = (d: Disparador, quien: number | null, atadura: Atadura | null = null): boolean => {
    const v = api.state.get(d.id);
    if (!v || d.activa === false) return false;
    if (agotados.has(d.id)) { if (quien !== null && d.tipo === "boton") api.rechazar(quien, tx("ya_usado", { nombre: d.nombre })); return false; }
    const listo = listos.get(d.id);
    if (listo !== undefined && api.tick() < listo) { if (quien !== null && d.tipo === "boton") api.rechazar(quien, tx("todavia_no", { nombre: d.nombre, s: Math.ceil((listo - api.tick()) / TICK_HZ) })); return false; }
    const n = Number(v.usos) + 1;
    const agotado = d.unSoloUso;
    if (agotado) agotados.add(d.id);
    if (d.cooldown > 0 && !agotado) listos.set(d.id, api.tick() + d.cooldown * TICK_HZ);
    poner(d, { usos: n, enEspera: d.cooldown > 0 && !agotado, agotado, alcance: agotado ? 0 : d.alcance });
    const texto = cortar(quien !== null && d.tipo !== "senal" ? tx(d.tipo === "zona" ? "entra_en" : "pulsa", { quien: nombreDe(quien), nombre: d.nombre }) : tx("salta", { nombre: d.nombre }), 120);
    const q = quien ?? 0;
    api.emit("disparado", { quien: q, disparador: d.id, nombre: d.nombre, n, texto }, { near: { x: d.x, z: d.z }, radius: CERCA_M });
    api.emit("senal", { quien: q, disparador: d.id, nombre: d.nombre, tipo: d.tipo, persona: quien !== null }, "server");
    if (alDisparar && SUCESOS_DE_APP.includes(d.tipo)) alDisparar({ suceso: d.tipo, disparador: d.id, nombre: d.nombre }, () => senales.quienParaApp(quien), salto.largo + 1);
    // an app's script fired it: `quien` would go out as 0, which is also somebody's entity. Only then: from the other sources a null may BE
    // entity 0 (see `oirSenal`), and that person keeps what the cable gives them.
    const receptores = quien === null && salto.deApp ? d.receptores.filter((r) => !DE_PERSONA.includes(r.accion)) : d.receptores;
    if (receptores.length < d.receptores.length) api.log(`«${d.id}»: lo lanzó el script de una app, sin persona; se omiten los receptores que actúan sobre una`);
    emitirReceptores(d, receptores, q, atadura);
    api.log(`${texto} (${n})`);
    return true;
  };

  /** One server-only `accion` per receiver; the feature that owns each action answers it. */
  const emitirReceptores = (d: Disparador, receptores: Receptor[], q: number, atadura: Atadura | null = null) => {
    const encargo = atadura && { puede: atadura, persona: api.who(q)?.id, nombre: d.nombre, avisada: false };
    let desde = api.tick();   // the wait of a step counts from the step before: they add up along the chain
    for (const [i, r] of receptores.entries()) {
      if (i && r.espera) desde += r.espera * TICK_HZ;
      if (desde <= api.tick()) { hacer(d.id, r, q); continue; }
      if (pendientes.length >= PENDIENTES_MAX) { api.log(`«${d.id}»: demasiadas acciones esperando (${PENDIENTES_MAX}); se omite «${r.accion}»`); continue; }
      pendientes.push({ cuando: desde, id: d.id, r, q, encargo });
    }
  };
  /** Actions waiting for their turn, in the order they were scheduled (the server's tick clock, never the page's). */
  const pendientes: { cuando: number; id: string; r: Receptor; q: number; encargo: Encargada | null }[] = [];
  /** A07-M11E: a chain an AI set off while building on someone's request; its waiting steps share this. `persona`: the AI's id, not its seat. */
  type Encargada = { puede: Atadura; persona: string | undefined; nombre: string; avisada: boolean };
  /** May this waiting step run now? A person's, or an AI's of its own, always. If not, the AI hears why and the log says it, once per chain. */
  const sigue = (id: string, q: number, c: Encargada | null): boolean => {
    const motivo = c ? c.puede("construir") : null;
    if (!c || motivo === null) return true;
    if (!c.avisada) {
      c.avisada = true;
      if (c.persona !== undefined && api.who(q)?.id === c.persona) api.rechazar(q, tx("espera_retirada", { motivo, nombre: cortar(c.nombre, 32) }));
      api.log(`«${id}»: no se hace lo que esperaba, pedido por ${c.persona ?? `e${q}`}: ${motivo}`);
    }
    return false;
  };
  const PENDIENTES_MAX = 512;
  /** Drop the waiting actions of one rule (delete, edit): a rule that is gone or rewritten must not run what its old text left waiting, even if a new rule takes the same id. */
  const cancelarPendientes = (id: string) => { for (let i = pendientes.length - 1; i >= 0; i--) if (pendientes[i]!.id === id) pendientes.splice(i, 1); };
  const hacer = (id: string, r: Receptor, q: number): number => {
    const { espera: _, ...accion } = r;
    const base: Msg = { quien: q, disparador: id, accion: r.accion, objeto: "", x: 0, y: 0, z: 0, mision: "", paso: 0, enlace: "", sonido: "", lado: "", sitio: "", tamano: 0, aspecto: "" };
    const oidos = api.emit("accion", { ...base, ...accion }, "server");
    if (!oidos) api.log(`«${id}»: nadie hace «${r.accion}» en este servidor`);
    return oidos;
  };

  /** A zone with `al_salir` just lost its LAST person (`quien`; null = they disconnected, nobody walked out). It does not
   * spend a use, wait for a cooldown or care whether the zone is spent: the way out is the other half of the way in. */
  const salir = (d: Disparador, quien: number | null) => {
    if (!d.alSalir.length) return;
    const q = quien ?? 0;
    const texto = cortar(quien !== null ? tx("sale_de", { quien: nombreDe(quien), nombre: d.nombre }) : tx("se_vacia", { nombre: d.nombre }), 120);
    const n = Math.max(1, Number(api.state.get(d.id)?.usos ?? 0));
    api.emit("disparado", { quien: q, disparador: d.id, nombre: d.nombre, n, texto }, { near: { x: d.x, z: d.z }, radius: CERCA_M });
    // nobody is there to be teleported or asked: what acts on a person is left out when the zone emptied by a disconnect
    const receptores = quien === null ? d.alSalir.filter((r) => !DE_PERSONA.includes(r.accion)) : d.alSalir;
    if (receptores.length < d.alSalir.length) api.log(`«${d.id}»: la zona se vació sin que nadie saliera andando; se omiten los receptores que actúan sobre una persona`);
    emitirReceptores(d, receptores, q);
    api.log(`${texto} (al salir)`);
  };

  const autoria = crearAutoria(api);

  api.on("pulsar", (e, m) => {
    const id = String(m.disparador ?? ""), d = lista.get(id);
    if (!d || d.tipo !== "boton") return api.rechazar(e, tx("no_hay_boton", { id: cortar(id, 16) }));
    if (d.activa === false) return api.rechazar(e, lang === "es" ? "Está apagada: no se dispara" : "This rule is off and will not fire.");
    if (!api.within(e, id)) return api.rechazar(e, tx("acercate", { nombre: d.nombre }));
    disparar(d, e, api.atadura(e));   // pressing asks nobody's permission; what is left waiting stays tied to the request, if there is one
  });

  // Dry run (builders only): reads, then answers the asker alone. Never wrap it in `conPaso`: it changes nothing.
  api.on("probar", (e, m) => {
    if (!api.puede(e, "construir")) return api.rechazar(e, tx("no_construye_editar"));
    const id = String(m.disparador ?? "");
    const r = ensayar({ api, idioma: lang, lista, listos, agotados, dentro, leer: (l, en) => leerDisparador(l, lang, en), aLinea: serializarDisparador, ajeno: autoria.ajeno, deOtro: autoria.deOtro, maxCables: DISPARADORES_MAX }, e, id, String(m.regla ?? ""), String(m.receptores ?? ""));
    const partes = enPartes(r.informe);
    for (const [i, informe] of partes.entries()) api.emit("probado", { disparador: cortar(id, 16), ok: r.ok, parte: i + 1, partes: partes.length, informe }, { to: e });
  });

  const { conPaso } = montarEdicion({ api, lang, candado, autoria, tx, opts, lista, agotados, dentro, montar, desmontar, poner, cancelarPendientes, guardar, nombreDe });
  montarDecir({ api, lang, candado, autoria, tx, opts, lista, montar, guardar, nombreDe, conPaso });
  const senales = montarSenales({ api, lang, fuentes: [...FUENTES_SENAL, ...(opts.fuentes ?? [])], porSenal, disparar, hacer, salto });
  puente = senales.puente;

  // Whoever disconnects takes their waiting person-bound actions with them (the entity number may be someone else's next);
  // waiting actions on the world (muestra, oculta, mueve…) are not theirs and still run.
  api.onLeave((e) => { for (let i = pendientes.length - 1; i >= 0; i--) if (pendientes[i]!.q === e && DE_PERSONA.includes(pendientes[i]!.r.accion)) pendientes.splice(i, 1); });
  api.onLeave((e) => { for (const [id, s] of dentro) if (s.delete(e) && s.size === 0) { const d = lista.get(id); if (d) salir(d, null); } });

  api.onTick((t) => {
    // waiting actions whose time has come (oldest first); a rule deleted meanwhile takes its waiting actions with it
    for (let i = 0; i < pendientes.length;) {
      const p = pendientes[i]!;
      if (t < p.cuando) { i++; continue; }
      pendientes.splice(i, 1);
      if (lista.has(p.id) && sigue(p.id, p.q, p.encargo)) hacer(p.id, p.r, p.q);
    }
    // cooldowns that end: say so in the state (the page can show «listo» again)
    for (const [id, cuando] of listos) if (t >= cuando) { listos.delete(id); const d = lista.get(id); if (d) poner(d, { enEspera: false }); }
    if (!dentro.size) return;
    const gente = api.players();
    for (const [id, s] of dentro) {
      const d = lista.get(id)!;
      const r2 = d.radio * d.radio;
      for (const e of gente) {
        const p = api.position(e);
        const esta = !!p && (p.x - d.x) ** 2 + (p.z - d.z) ** 2 <= r2 && Math.abs(p.y - d.y) <= 3;
        if (esta && !s.has(e)) { s.add(e); disparar(d, e); }
        else if (!esta && s.has(e)) { s.delete(e); if (s.size === 0) salir(d, e); }
      }
    }
  });

  // D-041 historias 3-4: the cable's own receivers (no other feature owns moving someone or sounding a note);
  // `da_paso` goes to features/misiones instead, with its own api.listen there. A receiver here is server-only
  // (quien = 0 would mean nobody in particular; today every firing names a real entity).
  api.listen("disparadores", "accion", (m) => {
    const quien = Number(m.quien);
    switch (String(m.accion)) {
      case "teletransporta": {
        const donde = api.teletransportar(quien, { x: Number(m.x), y: Number(m.y), z: Number(m.z) }, { radios: [0, 1, 2], caida: 1 });
        if (donde) api.emit("teletransportado", { quien, x: donde.x, y: donde.y, z: donde.z }, { to: quien });
        else api.log(`teletransporta: sin sitio libre cerca de (${m.x}, ${m.y}, ${m.z})`);
        return true;
      }
      case "vuelve_a_seguro":
        api.volverASeguro(quien);
        return true;
      // S6: «suena» ya NO se resuelve aquí. La pieza `sonido` (features/sonido) oye esta misma acción, busca el id en
      // el catálogo de la casa, decide la semilla y manda `sonido.suena` con su texto accesible — un fichero de
      // verdad en vez del pitido fijo que había aquí. Un receptor, un dueño: si lo resolviéramos los dos, cada
      // disparo sonaría dos veces y se anunciaría dos veces.
      case "suena":
        return false;
      // EFX4: «explota» belongs to features/explosion (it finds the place, picks who is near and tells their pages): one receiver, one owner
      case "explota":
        return false;
      // PZ3: «da_aspecto» belongs to features/aspecto (it checks the look against the world's list and dresses whoever caused it)
      case "da_aspecto":
        return false;
      case "abre_enlace":
        api.emit("enlace", { quien, enlace: String(m.enlace) }, { to: quien });
        return true;
      default:
        return false;
    }
  });
  }, enMundo);
  return Object.assign(part, { apps });
};

export default crearDisparadores();
