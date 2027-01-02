// sucesos — server part (v1, Y48). The server runs every event, once a second (PASO_TICKS ticks): it counts the
// announcement down, advances a running event by whole numbers (`ritmo`), remembers who stood in the zone, and at the
// end gives EVERY participant the whole reward and draws the chained event from its own integer RNG (core's mulberry32,
// seeded: same seed and same visits → the same chain). A feature never touches the simulation, so this RNG is a stream of
// its own, kept apart from the sim's. Nothing here reads a clock or `Math.random`.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { textoNoPuede, guardarEnMundo, puedeInterruptor, vigilarPermiso, conDeshacer } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { sucesos, ALCANCE_M, PASO_TICKS } from "./feature.ts";
import { PROGRESO_ESCALA } from "./feature.ts";
import { elegirSiguiente, leerSucesos, ritmo } from "./esquema.ts";
import type { Fase } from "./feature.ts";
import type { SucesoFichero } from "./esquema.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { cortar } from "../valores.ts";

type Vivo = { f: SucesoFichero; fase: Fase; quedan: number; progreso: number; ayudan: number; hitos: number; participantes: string[]; desde: number; vez: number };
// `participantes` = who took part, by identity: "g:<guest>", or "e<entity>" while unidentified (never saved: a seat number means nothing after a restart).
type Guardado = { fase?: unknown; quedan?: unknown; progreso?: unknown; ayudan?: unknown; hitos?: unknown; paginas?: unknown; vez?: unknown };
/** The last celebration that paid: what and to whom, kept to hand over after a restart what the bag did not get to write. */
type Deuda = { vez: number; cosa: string; cuanto: number; ids: string[] };
/** Participants per store page (a store value is at most 4,096 bytes). */
const POR_PAGINA = 30;

const personas = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);
/** The sentence a card and `mirar` give for an event in its phase. */
export function fraseDe(nombre: string, fase: Fase, quedan: number, progreso: number, ayudan: number): string {
  if (fase === "anunciado") return `${nombre}: empieza en ${quedan} s.`;
  if (fase === "curso") return `${nombre}: va por el ${Math.floor(progreso / 10)} %, ${ayudan ? `${personas(ayudan)} ayudando` : "avanza solo, sin nadie"}.`;
  return `${nombre}: ahora no pasa nada.`;
}

export const FICHERO = "sucesos.json", ESQUEMA = "numinia-engine/sucesos@1";
const TEXTOS: Record<string, Record<string, string>> = {
  en: { apagado: "Events are off in this world (whoever directs turns them on in Features).", no_hay: "There is no event «{id}».", en_marcha: "{nombre} is already running.", ya_on: "Events are already on.", ya_off: "Events are already off.", ninguno_vale: "sucesos.json lists events but none is valid: fix them by hand (the server log gives the reason for each) before turning them on.", uso: "Type /evento and the name: {lista}.", sin_sucesos: "this world has no events" },
  es: { apagado: "Los sucesos están apagados en este mundo (quien dirige los enciende en Funcionalidades).", no_hay: "No hay ningún evento «{id}».", en_marcha: "{nombre} ya está en marcha.", ya_on: "Los sucesos ya están encendidos.", ya_off: "Los sucesos ya están apagados.", ninguno_vale: "sucesos.json lista eventos pero ninguno vale: arréglalos a mano (el motivo de cada uno está en el registro del servidor) antes de encender.", uso: "Escribe /evento y el nombre: {lista}.", sin_sucesos: "este mundo no tiene sucesos" },
};
const t = (lang: string, k: string, v: Record<string, string> = {}) => (TEXTOS[lang]?.[k] ?? TEXTOS.en[k] ?? k).replace(/\{(\w+)\}/g, (_m, n) => v[n] ?? "");
const redondo = (n: number) => Math.round(n * 100) / 100;

const enMundo: WorldPart = {
  files: ["sucesos.json"],
  load: (w) => {
    const crudo = w.read("sucesos.json"), leido = crudo === undefined ? null : leerSucesos(crudo);
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] sucesos.json: ${pr.path}: ${pr.message} (esa línea no se usa)`);
    return crearSucesos({ sucesos: leido?.valor, activa: leido?.activa ?? false, io: w.io, idioma: w.language });
  },
};
/** `activa`: the switch (absent = on when `sucesos` is given, off otherwise). `io`: the world's folder, where the switch keeps sucesos.json (none = it lasts in the server's store). */
export const crearSucesos = (opts: { sucesos?: SucesoFichero[]; semilla?: number; activa?: boolean; io?: EntornoMundo; idioma?: string } = {}) => serverPart(sucesos, (api: ServerApi) => {
  const lang = opts.idioma ?? "es";
  // Without a folder to write, what the switch changed (on/off and the list it made) lives in the server's store, so it survives a restart.
  const guardadoEstado = opts.io?.escribir ? undefined : api.store.get("estado") as { activa?: boolean; sucesos?: unknown } | undefined;
  let encendido = typeof guardadoEstado?.activa === "boolean" ? guardadoEstado.activa : (opts.activa ?? opts.sucesos !== undefined);
  let lista: SucesoFichero[] = guardadoEstado?.sucesos !== undefined ? leerSucesos({ sucesos: guardadoEstado.sucesos }).valor : opts.sucesos ?? [];
  const vivos: Vivo[] = [];
  const semillaGuardada = api.store.get("rng");
  const rng = new Uint32Array([typeof semillaGuardada === "number" ? semillaGuardada >>> 0 : (opts.semilla ?? 1) >>> 0]); // the draw goes on where it was
  // ── what survives a restart: `v:<id>` (phase, what is left, progress), `p:<id>:<n>` (who took part) ──
  const entero = (x: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(x) || 0)));
  const paginasDe = (id: string) => entero((api.store.get(`v:${id}`) as Guardado | undefined)?.paginas, 1000);
  /** One small record per live event and per step (the store is appended to disk once a second); participants only when they change. */
  const guardar = (v: Vivo, gente = false) => {
    const { id } = v.f, antes = paginasDe(id);
    let paginas = antes;
    if (gente) {
      const ids = v.participantes.filter((k) => k.startsWith("g:"));
      paginas = Math.ceil(ids.length / POR_PAGINA);
      for (let j = 0; j < paginas; j++) if (!api.store.set(`p:${id}:${j}`, ids.slice(j * POR_PAGINA, (j + 1) * POR_PAGINA))) api.log(`sucesos: no pude guardar quién toma parte en «${id}»`);
      for (let j = paginas; j < antes; j++) api.store.delete(`p:${id}:${j}`);
    }
    if (!api.store.set(`v:${id}`, { fase: v.fase, quedan: v.quedan, progreso: v.progreso, ayudan: v.ayudan, hitos: v.hitos, paginas, vez: v.vez })) api.log(`sucesos: no pude guardar «${id}»`);
  };
  /** A new celebration's number: one counter for the world, never reset, so a number is not used for two celebrations. */
  const otraVez = (): number => { const n = entero(api.store.get("vez"), 2_000_000_000) + 1; api.store.set("vez", n); return n; };
  const deudaDe = (id: string): Deuda | null => {
    const d = api.store.get(`d:${id}`) as { vez?: unknown; cosa?: unknown; cuanto?: unknown; paginas?: unknown } | undefined;
    if (!d) return null;
    const ids: string[] = [];
    for (let j = 0; j < entero(d.paginas, 1000); j++) { const p = api.store.get(`d:${id}:${j}`); if (Array.isArray(p)) ids.push(...p.filter((k): k is string => typeof k === "string")); }
    return { vez: entero(d.vez, 2_000_000_000), cosa: String(d.cosa ?? ""), cuanto: entero(d.cuanto, 1_000_000), ids };
  };
  const guardarDeuda = (id: string, d: Deuda | null) => {
    const antes = entero((api.store.get(`d:${id}`) as { paginas?: unknown } | undefined)?.paginas, 1000), paginas = d ? Math.ceil(d.ids.length / POR_PAGINA) : 0;
    for (let j = 0; j < paginas; j++) if (!api.store.set(`d:${id}:${j}`, d!.ids.slice(j * POR_PAGINA, (j + 1) * POR_PAGINA))) api.log(`sucesos: no pude guardar a quién se debe el premio de «${id}»`);
    for (let j = paginas; j < antes; j++) api.store.delete(`d:${id}:${j}`);
    if (paginas) api.store.set(`d:${id}`, { vez: d!.vez, cosa: d!.cosa, cuanto: d!.cuanto, paginas });
    else api.store.delete(`d:${id}`);
  };
  /** Only what was already owed when the server started: by event id, who has not been back yet. */
  const atrasados = new Map<string, Set<string>>();
  const olvidar = (id: string) => { guardarDeuda(id, null); atrasados.delete(id); for (let j = paginasDe(id) - 1; j >= 0; j--) api.store.delete(`p:${id}:${j}`); api.store.delete(`v:${id}`); };
  const recuperar = (v: Vivo): boolean => {
    const g = api.store.get(`v:${v.f.id}`) as Guardado | undefined;
    if (!g || !["dormido", "anunciado", "curso"].includes(g.fase as string)) return false;
    v.fase = g.fase as Fase; v.quedan = entero(g.quedan, v.f.aviso); v.progreso = entero(g.progreso, PROGRESO_ESCALA); v.ayudan = entero(g.ayudan, 1000); v.hitos = entero(g.hitos, 3);
    v.vez = entero(g.vez, 2_000_000_000) || (v.fase === "dormido" ? 0 : otraVez()); // saved before celebrations had a number
    for (let j = 0; j < paginasDe(v.f.id); j++) { const p = api.store.get(`p:${v.f.id}:${j}`); if (Array.isArray(p)) v.participantes.push(...p.filter((k): k is string => typeof k === "string" && k.startsWith("g:"))); }
    return true;
  };
  const claveDe = (e: number) => { const w = api.who(e); return w ? `g:${w.id}` : `e${e}`; };
  /** One participant changes name (identified, joined to an account) or goes (`a` empty). */
  const renombrar = (de: string, a: string) => {
    for (const v of vivos) {
      if (!v.participantes.includes(de)) continue;
      v.participantes = [...new Set(v.participantes.map((k) => (k === de ? a : k)).filter(Boolean))];
      guardar(v, true);
    }
  };
  const por = (id: string) => vivos.find((v) => v.f.id === id);
  const publicar = (v: Vivo, texto?: string) => {
    const { f } = v;
    const m: Msg = { nombre: f.nombre, x: f.x, y: f.y ?? 0, z: f.z, radio: f.radio, fase: v.fase, quedan: v.quedan, progreso: Math.floor(v.progreso / (PROGRESO_ESCALA / 1000)), ayudan: v.ayudan, texto: cortar(texto ?? fraseDe(f.nombre, v.fase, v.quedan, Math.floor(v.progreso / (PROGRESO_ESCALA / 1000)), v.ayudan), 120) };
    if (!api.state.set(f.id, m, { at: { x: f.x, z: f.z } })) api.log(`sucesos: «${f.id}» no cabe en el esquema`);
  };
  const anunciar = (v: Vivo) => {
    v.fase = "anunciado"; v.quedan = v.f.aviso; v.progreso = 0; v.ayudan = 0; v.hitos = 0; v.participantes = []; v.vez = otraVez(); v.desde = api.tick(); // it counts from the NEXT step, never in the one that woke it
    publicar(v); guardar(v, true);
    api.emit("anuncio", { id: v.f.id, nombre: cortar(v.f.nombre, 60), texto: cortar(v.f.anuncio, 120), quedan: v.quedan }, { near: { x: v.f.x, z: v.f.z }, radius: ALCANCE_M });
    api.log(`[sucesos] ${v.f.id} anunciado (empieza en ${v.quedan} s)`);
  };
  /** Put the world's events in the shared state (the ones the file says start with the server get their announcement on the first step: nobody is here yet to hear it, the card tells whoever arrives). */
  const montar = () => {
    for (const f of lista) {
      const v: Vivo = { f, fase: "dormido", quedan: 0, progreso: 0, ayudan: 0, hitos: 0, participantes: [], desde: -1, vez: 0 };
      vivos.push(v);
      if (!recuperar(v) && f.empieza) { v.fase = "anunciado"; v.quedan = f.aviso; v.vez = otraVez(); guardar(v); }
      const d = deudaDe(f.id);
      if (d) atrasados.set(f.id, new Set(d.ids));
      publicar(v);
    }
    // an event the file no longer has (removed or renamed): what was kept of it is dropped
    for (const k of api.store.keys()) if (k.startsWith("v:") && !por(k.slice(2))) olvidar(k.slice(2));
  };
  const desmontar = () => { for (const v of vivos) { api.state.delete(v.f.id); olvidar(v.f.id); } vivos.length = 0; };
  /** Keep the switch: in sucesos.json (every other key kept as it is), else in the server's store. */
  const guardarInterruptor = (cambios: Record<string, unknown>): string => {
    const r = guardarEnMundo(opts.io, FICHERO, ESQUEMA, cambios, api.log);
    if (r === "sin carpeta") { api.store.set("estado", { activa: encendido, sucesos: lista, ...cambios }); return ""; }
    return r;
  };
  if (encendido) montar();

  const donde = (v: Vivo) => ({ near: { x: v.f.x, z: v.f.z }, radius: ALCANCE_M });
  const termina = (v: Vivo) => {
    const { f } = v;
    const quienes = new Set(v.participantes), vistos = new Set<string>();
    const premiados: number[] = []; // one seat per person: two tabs of the same guest are one participant
    for (const e of [...api.players()].sort((a, b) => a - b)) { const k = claveDe(e); if (quienes.has(k) && !vistos.has(k)) { vistos.add(k); premiados.push(e); } }
    const sig = elegirSiguiente(f.siguiente, rng);
    // who is owed is kept before the event is kept as finished; the number makes handing it over again harmless
    const ids = f.recompensa.cosa && f.recompensa.cuanto > 0 ? premiados.map(claveDe).filter((k) => k.startsWith("g:")) : [];
    guardarDeuda(f.id, { vez: v.vez, cosa: f.recompensa.cosa, cuanto: f.recompensa.cuanto, ids });
    atrasados.delete(f.id);
    v.fase = "dormido"; v.quedan = 0; v.progreso = 0; v.ayudan = 0; v.hitos = 0; v.participantes = [];
    api.store.set("rng", rng[0]); guardar(v, true);
    for (const e of premiados) { // the WHOLE reward to each one: the same for everybody, never divided
      api.emit("recompensa", { id: f.id, nombre: cortar(f.nombre, 60), texto: cortar(f.recompensa.texto, 120), cosa: f.recompensa.cosa, cuanto: f.recompensa.cuanto }, { to: e });
      if (f.recompensa.cosa && f.recompensa.cuanto > 0) api.emit("otorga", { id: f.id, quien: e, cosa: f.recompensa.cosa, cuanto: f.recompensa.cuanto, vez: v.vez }, "server");
    }
    const texto = f.final || `${f.nombre} ha terminado${premiados.length ? `: ${personas(premiados.length)} tomaron parte` : ""}.`;
    api.emit("termina", { id: f.id, nombre: cortar(f.nombre, 60), texto: cortar(texto, 120), participantes: premiados.length, siguiente: sig }, donde(v));
    api.emit("cadena", { id: f.id, siguiente: sig, participantes: premiados.length }, "server");
    api.log(`[sucesos] ${f.id} termina: ${premiados.length} participante(s), siguiente «${sig}»`);
    publicar(v);
    const otro = sig ? por(sig) : undefined;
    if (otro && otro.fase === "dormido") anunciar(otro);
    else if (otro) api.log(`[sucesos] ${sig} ya estaba en marcha: no se anuncia otra vez`);
  };
  const paso = (v: Vivo) => {
    const { f } = v;
    if (v.desde === api.tick()) return;
    if (v.fase === "anunciado") {
      v.quedan = Math.max(0, v.quedan - 1);
      if (v.quedan > 0) { guardar(v); return publicar(v); }
      v.fase = "curso"; v.progreso = 0; v.hitos = 0; guardar(v);
      api.emit("hito", { id: f.id, nombre: cortar(f.nombre, 60), texto: cortar(`${f.nombre} ha empezado. Quien esté en su zona lo acelera.`, 120), progreso: 0, ayudan: 0 }, donde(v));
      return publicar(v);
    }
    if (v.fase !== "curso") return;
    const dentro = api.overlapSphere(f.x, f.y ?? 0, f.z, f.radio);
    let nuevo = false;
    for (const e of dentro) { const k = claveDe(e); if (!v.participantes.includes(k)) { v.participantes.push(k); nuevo = true; } }
    v.ayudan = dentro.length;
    v.progreso = Math.min(PROGRESO_ESCALA, v.progreso + ritmo(f, dentro.length));
    const cuarto = Math.floor(v.progreso / (PROGRESO_ESCALA / 4));
    if (v.progreso < PROGRESO_ESCALA && cuarto > v.hitos) {
      v.hitos = cuarto;
      api.emit("hito", { id: f.id, nombre: cortar(f.nombre, 60), texto: cortar(`${f.nombre}: ${cuarto * 25} %, ${v.ayudan ? personas(v.ayudan) + " ayudando" : "avanza solo"}.`, 120), progreso: cuarto * 250, ayudan: v.ayudan }, donde(v));
    }
    if (v.progreso >= PROGRESO_ESCALA) return termina(v);
    guardar(v, nuevo); publicar(v);
  };
  api.onTick((t) => { if (encendido && t % PASO_TICKS === 0) for (const v of vivos) paso(v); });

  const mirar = (e: number, id: string) => {
    if (!encendido) return api.rechazar(e, t(lang, "apagado"));
    const v = por(id);
    if (!v) return api.rechazar(e, t(lang, "no_hay", { id: cortar(id, 16) }));
    api.emit("estado", { id, texto: cortar(fraseDe(v.f.nombre, v.fase, v.quedan, Math.floor(v.progreso / (PROGRESO_ESCALA / 1000)), v.ayudan), 120) }, { to: e });
  };
  const lanzar = (e: number, id: string) => {
    if (!encendido) return api.rechazar(e, t(lang, "apagado"));
    if (!puedeInterruptor(api, e)) return api.rechazar(e, textoNoPuede(lang));
    const v = por(id);
    if (!v) return api.rechazar(e, t(lang, "no_hay", { id: cortar(id, 16) }));
    if (v.fase !== "dormido") return api.rechazar(e, t(lang, "en_marcha", { nombre: v.f.nombre }));
    anunciar(v);
  };
  api.on("mirar", (e, m) => mirar(e, String(m.id ?? "")));
  api.on("lanzar", (e, m) => lanzar(e, String(m.id ?? "")));

  /** After a restart: hand over again to whoever comes back; the bag ignores what it already wrote down. */
  const entregarAtrasado = (e: number) => {
    const k = claveDe(e);
    for (const [id, quienes] of atrasados) {
      if (!quienes.delete(k)) continue;
      const d = deudaDe(id);
      if (!d) continue;
      api.log(`[sucesos] ${id}: repaso el premio de ${k.slice(2)} tras el reinicio`);
      api.emit("otorga", { id, quien: e, cosa: d.cosa, cuanto: d.cuanto, vez: d.vez, atrasado: true }, "server");
    }
  };
  api.onPersona({ olvidar: (id) => {
    const suyo = `g:${id}`;
    renombrar(suyo, "");
    for (const k of api.store.keys()) if (/^d:[^:]+$/.test(k)) { const f = k.slice(2), d = deudaDe(f); if (d?.ids.includes(suyo)) guardarDeuda(f, { ...d, ids: d.ids.filter((x) => x !== suyo) }); }
    for (const q of atrasados.values()) q.delete(suyo);
    for (const k of api.store.keys()) { const l = k.startsWith("p:") ? api.store.get(k) : null; if (Array.isArray(l) && l.includes(suyo)) api.store.set(k, l.filter((x) => x !== suyo)); } // pages of an event that is not running
  } });
  api.onIdentify((e, who) => { renombrar(`e${e}`, `g:${who.id}`); if (encendido) entregarAtrasado(e); });
  api.onLeave((e) => { renombrar(`e${e}`, ""); }); // the seat will be someone else's
  api.onAdoptar((invitado, sub) => {
    const de = `g:${invitado}`, a = `g:${sub}`;
    renombrar(de, a);
    for (const v of vivos) {
      const d = deudaDe(v.f.id);
      if (d?.ids.includes(de)) guardarDeuda(v.f.id, { ...d, ids: [...new Set(d.ids.map((k) => (k === de ? a : k)))] });
      const quienes = atrasados.get(v.f.id);
      if (quienes?.delete(de)) quienes.add(a);
    }
  });
  api.onJoin((e) => { api.emit("encendido", { activa: encendido }, { to: e }); });
  vigilarPermiso(api);
  /** The switch: who directs or rules turns the events on or off for the whole world. The file's events are kept either way; what was running stops when it is off. */
  api.on("encender", conDeshacer(api, "sucesos", () => encendido, (e, m) => {
    if (!puedeInterruptor(api, e)) return api.rechazar(e, textoNoPuede(lang));
    const activa = m.activa === true, quien = api.nombreDe(e);
    if (activa === encendido) return api.rechazar(e, t(lang, activa ? "ya_on" : "ya_off"));
    if (activa) {
      let nuevos = lista, cambios: Record<string, unknown> = { activa: true };
      if (!nuevos.length) { // first time, no event defined: a sleeping example a few metres from who turns it on (the director launches it with the card or /evento), kept in sucesos.json
        const escrito = (opts.io?.leer?.(FICHERO) as { sucesos?: unknown } | undefined)?.sucesos;
        if (Array.isArray(escrito) && escrito.length) return api.rechazar(e, t(lang, "ninguno_vale"));
        const p = api.position(e);
        if (!p) return;
        const ejemplo = { id: "ejemplo", nombre: "Suceso de ejemplo", x: redondo(p.x + 10), z: redondo(p.z), y: redondo(p.y), radio: 8, anuncio: "Algo se acerca: quien esté cerca lo acelera", aviso: 10, duracion: 120, recompensa: { texto: "Has tomado parte en el suceso", cosa: "", cuanto: 0 } };
        const leido = leerSucesos({ sucesos: [ejemplo] });
        nuevos = leido.valor;
        cambios = { activa: true, sucesos: [ejemplo] };
      }
      const fallo = guardarInterruptor(cambios);
      if (fallo) return api.rechazar(e, fallo);
      lista = nuevos; encendido = true; montar();
      api.emit("encendido", { activa: true }, "all");
      api.log(`[sucesos] ${quien} enciende los sucesos (${lista.length})`);
    } else {
      const fallo = guardarInterruptor({ activa: false });
      if (fallo) return api.rechazar(e, fallo);
      encendido = false; desmontar();
      api.emit("encendido", { activa: false }, "all");
      api.log(`[sucesos] ${quien} apaga los sucesos (la lista se guarda; lo que corría se para)`);
    }
  }));

  // the chat (a keyboard, VR included): /evento <id> (what is going on) · /evento <id> lanzar (who directs)
  api.ordenDeChat(["evento"], (from, partes) => {
    if (!encendido) { api.rechazar(from, t(lang, "apagado")); return true; }
    const id = (partes[1] ?? "").toLowerCase();
    if (!id) { api.rechazar(from, t(lang, "uso", { lista: vivos.map((v) => v.f.id).join(", ") || t(lang, "sin_sucesos") })); return true; }
    if ((partes[2] ?? "").toLowerCase() === "lanzar") lanzar(from, id); else mirar(from, id);
    return true;
  });
}, enMundo);

export default crearSucesos();
