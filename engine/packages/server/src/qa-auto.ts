// QA mode, MIS1: the QA adventure's steps tick themselves when the SERVER sees the tester do the thing. The tester's verdict
// (Passes / Partly / Fails, answered at the judge) stays the tester's own: it is kept apart from the automatic mark, which only
// says «this was seen done», never «it works». Either normally counts; primer-paso still needs the tester's visual check. When every step of an
// adventure is done the adventure is complete (`hechas` of the quest book, through the `puertaQA` seam of features/misiones).
//
// What is seen, and where it comes from (all server-side, never the page's word):
//   andar · correr · salto · doble-salto   the avatar's own movement, tick by tick (position and `enSuelo`)
//   impulso                                the dash feature's event `impulsa` (so a different dash keeps the step as long as it says it)
//   trepar                                 the trepar feature's event `corona` (the climber reached the top)
//   editar-anclado                         the objetos feature's server event `hizo` (a turn or a scale) on a thing whose shared state says `fijado`
//                                          (a pinned thing keeps its place but may still be turned and scaled; its pin comes from the state, not the page)
//   teletransporte                         the teletransporte feature's event `llega`
//   teletransporte-aspecto                 the same event `llega` (the look is the page's; the server only sees the trip)
//   efectos-golpe                          the lucha feature's events `golpe` and `habilidad` (the hitter is `de`)
//   explosion-ver                          the explosion feature's event `explota`: everyone within the 40 m it is told to
//   trampolin-saltar                       the trampolin feature's event `lanza` (the launched person is `quien`)
//   aspecto-cambiar                        the aspecto feature's server event `viste` (who put a look on is `quien`)
//   musica-altavoz                         the musica feature's shared state: a speaker that plays and a person within its radius (every 10 ticks)
//   primer-paso                            a walk since joining, then the red cube picked up within reach; only the tester sees the first frame and sign
//   chat                                   the chat feature's event `dicho`
//   avatar                                 the avatar feature's shared state for that person changing after they joined
//   capsulas-lanzar                        the capsulas feature's event `desplegada` (the capsule's id is `cap-<owner entity>`: the thrower)
//   capsulas-usar                          the pesca feature's event `lanzado` on a site whose id is a capsule's (`cap-…`): a cast at a capsule's pond
//   capsulas-recoger                       the capsulas feature's event `plegada` with `motivo` = recoger (the owner folded their own capsule)
//   anim-derribado                         the derribado feature's event `cae` (the person who was felled is `quien`)
// (capsulas-no, the refusals, has no detector: `rechazado` does not say who it was told to.)
// Every other step (stairs, ramps, looks, feel) has no detector: only the verdict ticks it. Which steps are seen is data: `auto: true` in
// qa-pruebas.json; this file keeps one detector per such key and the test fails when the two lists differ.
//
// Records (kept per person, so a second device of the same person sees the first one's progress; each says which device did it):
//   in the store `qa:<guest>`  { pasos: { <clave>: { auto?: Marca, veredicto?: Marca & { v } } }, hechas: [<adventure>…] }
//   in the session log         { k: "auto", ev: "paso", clave, mision, via, persona, … }  and  { k: "auto", ev: "aventura", mision, pasos }
//   Marca = { t: ISO instant, via: the event that showed it, aparato: device name or null, sesion: session id or null }
// docs/extender/modo-qa.md («Automatic marks»).
import { defineFeature, serverPart } from "../../feature/src/index.ts";
import type { ServerApi, ServerPart } from "../../feature/src/index.ts";
import { fxToFloat } from "../../core/src/index.ts";
import { RUN_SPEED, TICK_HZ } from "../../sim/src/index.ts";
import { listaDePruebas } from "./qa-lista.ts";
import type { ListaQA } from "./qa-lista.ts";

/** Walking counts after this many metres walked (not run, not dashed), running after this many seconds held, in one go. */
export const ANDAR_M = 8;
export const CORRER_S = 4;
/** A run is any pace from this share of the world's running pace up (a dash is left out: see `impulsa`). */
export const CORRER_DESDE = 0.75;
/** One tick moving this far (m) is not walking: a teleport or a put-back. A jump's first tick rises at least SALTO_SUBE m. */
export const SALTO_TICK_M = 1.5;
export const SALTO_SUBE = 0.25;
/** A second push upward in the air: gravity only ever lowers a tick's rise (by 0.05 m), so any tick that rises more than the one before is a push (m/tick). */
export const SALTO_AIRE = 0.05;
/** After a dash event the push shows in the movement for this many ticks: they are not walking, running or jumping. */
export const IMPULSO_TICKS = 12;
/** The avatar's choice counts as changed only after this many ticks in the world (what was saved comes back at identify). */
export const AVATAR_TRAS_TICKS = 60;
/** How far (m) a blast is told to a person, as in features/explosion (a person that near saw it). */
export const EXPLOSION_VER_M = 40;

/** The steps this file has a detector for (the keys it passes to `visto`); qa-pruebas.json's `auto` steps are exactly these. */
export const AUTO_DETECTORES = ["andar", "correr", "salto", "doble-salto", "impulso", "trepar", "teletransporte", "teletransporte-aspecto", "efectos-golpe", "explosion-ver", "trampolin-saltar", "aspecto-cambiar", "musica-altavoz", "primer-paso", "chat", "avatar", "editar-anclado", "capsulas-lanzar", "capsulas-usar", "capsulas-recoger", "anim-derribado", "gesto-aplaudir"] as const;
/** Steps seen by a detector here whose `auto: true` flag is not (yet) in qa-pruebas.json: they count as automatic all the same. When the flag
 *  is added to the data, the key can leave this list (the test takes the union of both). */
export const AUTO_ADICIONALES: readonly string[] = [];
/** The owner of a capsule site: its id is `cap-<entity>` (features/colocar.ts PREFIJO_CAPSULA); null for anything else. */
const duenoDeCapsula = (id: unknown): number | null => { const m = /^cap-(\d{1,9})$/.exec(String(id ?? "")); return m ? Number(m[1]) : null; };

const quien = { kind: "int", min: 0, max: 1_000_000 } as const;
export const qaAuto = defineFeature({
  id: "qa-auto",
  version: 1,
  level: "base",
  describe: "Modo QA: el servidor marca solo los pasos de la lista de pruebas que ve hacer (andar, correr, saltar, dash, teletransporte, chat, avatar) y da la aventura por hecha cuando están todos. El veredicto sigue siendo de quien prueba. Solo existe en un servidor en modo QA.",
  store: { describe: "Por invitado (`qa:<id>`): para cada paso, la marca automática y el veredicto (cuándo, desde qué aparato) y las aventuras ya completas.", personas: ["qa:<id>"] },
  events: {
    hecho: { describe: "A ti solo: el servidor ha visto que hacías un paso de la lista de QA y lo marca (no es un veredicto).", fields: { clave: { kind: "text", maxBytes: 32 }, texto: { kind: "text", maxBytes: 120 } }, announce: { text: "{texto}", sound: "paso", importance: 1 } },
    completa: { describe: "A ti solo: todos los pasos de una aventura de QA están hechos (vistos o con veredicto). Las misiones la dan por completada.", fields: { quien, mision: { kind: "text", maxBytes: 32 }, texto: { kind: "text", maxBytes: 120 } }, announce: { text: "{texto}", sound: "exito", importance: 2 } },
  },
});

export type Marca = { t: string; via: string; aparato: string | null; sesion: string | null };
export type PasoQA = { auto?: Marca; veredicto?: Marca & { v: string } };
export type FichaQA = { pasos: Record<string, PasoQA>; hechas: string[] };
export type Aparato = { sesion?: string; clase?: string; aparato?: string } | null;
export type OpcionesAuto = {
  idioma: string;
  /** The tests the world declares (`listaDePruebas`). Absent or empty: the server still measures every step it can see, but no adventure completes. */
  lista?: ListaQA;
  ahora?: () => number;
  /** The world's pace (entorno.json `movimiento`), m/s: a world that runs slower or faster moves the running bar with it. */
  movimiento?: { andar?: number; correr?: number } | null;
  /** The device of a connection (its session's `entrada`): Sesiones.aparatoDe. */
  aparato?: (entity: number) => Aparato;
  /** A line for the session log (kind `auto`): Sesiones.auto. */
  anota?: (entity: number, datos: Record<string, unknown>) => void;
  /** Mark an adventure done in the quest book (the `puertaQA` seam of the misiones part: `puertaDeMisiones`). */
  completar?: (entity: number, mision: string) => void;
};
/** The seam features/misiones puts on its part (found by id, as the composition root does for the espejo: this package never imports features/). */
export const puertaDeMisiones = (partes: readonly ServerPart[]): OpcionesAuto["completar"] => {
  const puerta = (partes.find((p) => p.feature.id === "misiones") as (ServerPart & { puertaQA?: { completar: (e: number, m: string) => void } }) | undefined)?.puertaQA;
  return puerta ? (e, m) => puerta.completar(e, m) : undefined; // read at call time: the part fills it when it is set up
};
export type QaAuto = {
  part: ServerPart;
  /** The tester answered a test at the judge (the page's report that the session log kept). Kept apart from the automatic mark. */
  veredicto(entity: number, clave: string, veredicto: string): void;
  /** What is known of a person's steps (their guest key, `g:<id>`, or `e<entity>` with no identity), for tests and tools. */
  ficha(clave: string): FichaQA | undefined;
};

type Cuerpo = { t0: number; x: number; y: number; z: number; dy: number; suelo: boolean; hay: boolean; andado: number; corriendo: number; hueco: number; dash: number; arco: boolean; avatar: string | null };

const guardada = (v: unknown): FichaQA | null => {
  if (!v || typeof v !== "object") return null;
  const o = v as { pasos?: unknown; hechas?: unknown };
  if (!o.pasos || typeof o.pasos !== "object" || !Array.isArray(o.hechas)) return null;
  return { pasos: { ...(o.pasos as Record<string, PasoQA>) }, hechas: o.hechas.filter((h): h is string => typeof h === "string") };
};

export function crearQaAuto(o: OpcionesAuto): QaAuto {
  const ahora = o.ahora ?? (() => Date.now());
  const lista = o.lista ?? listaDePruebas(() => []);
  const detecta = (clave: string) => (AUTO_DETECTORES as readonly string[]).includes(clave) || AUTO_ADICIONALES.includes(clave);
  const personas = new Map<string, FichaQA>();
  let api: ServerApi | null = null;
  const textos = o.idioma === "es"
    ? { visto: "Visto: ", hecha: "Aventura completa: " }
    : { visto: "Seen: ", hecha: "Adventure complete: " };

  const claveDe = (e: number): string => { const w = api?.who(e); return w ? `g:${w.id}` : `e${e}`; };
  const ficha = (e: number): FichaQA => {
    const k = claveDe(e);
    let f = personas.get(k);
    if (!f) { f = (k.startsWith("g:") ? guardada(api?.store.get(`qa:${k.slice(2)}`)) : null) ?? { pasos: {}, hechas: [] }; personas.set(k, f); }
    return f;
  };
  const guardar = (e: number) => { const k = claveDe(e); if (k.startsWith("g:")) api?.store.set(`qa:${k.slice(2)}`, personas.get(k)); };
  const marca = (e: number, via: string): Marca => { const d = o.aparato?.(e) ?? null; return { t: new Date(ahora()).toISOString(), via, aparato: d?.aparato ?? null, sesion: d?.sesion ?? null }; };
  const persona = (e: number): string | null => api?.who(e)?.nombre.slice(0, 40) ?? null;

  /** Do not close the book at pickup: the sign visit and the visual verdict are still ahead. */
  const revisar = (e: number, mision: string | undefined) => {
    if (!api || !mision) return;
    const f = ficha(e), pasos = lista.pasosDe(mision);
    if (f.hechas.includes(mision) || !pasos.length || !pasos.every((c) => f.pasos[c]?.veredicto || (c !== "primer-paso" && f.pasos[c]?.auto))) return;
    f.hechas.push(mision); guardar(e);
    o.anota?.(e, { ev: "aventura", mision, pasos: pasos.length, persona: persona(e), aparato: o.aparato?.(e)?.aparato ?? null });
    o.completar?.(e, mision);
    api.emit("completa", { quien: e, mision, texto: `${textos.hecha}${lista.tituloDe(mision) ?? mision}` }, { to: e });
  };

  /** The server saw `e` do the step `clave` (once per person: the first time stays). */
  const visto = (e: number, clave: string, via: string) => {
    if (!api || !detecta(clave)) return;
    const w = api.who(e);
    if (w?.id.startsWith("ia-")) return; // an AI inhabitant is nobody's tester
    const f = ficha(e), p = (f.pasos[clave] ??= {});
    if (p.auto) return;
    const m = p.auto = marca(e, via);
    guardar(e);
    const mision = lista.misionDe(clave);
    o.anota?.(e, { ev: "paso", clave, mision, via, persona: persona(e), aparato: m.aparato });
    api.emit("hecho", { clave, texto: `${textos.visto}${lista.nombreDe(clave) ?? clave}` }, { to: e });
    revisar(e, mision);
  };

  const veredicto = (e: number, clave: string, v: string) => {
    if (!api || !(lista.claves.includes(clave) || detecta(clave)) || api.who(e)?.id.startsWith("ia-")) return;
    const f = ficha(e), p = (f.pasos[clave] ??= {});
    p.veredicto = { ...marca(e, "veredicto"), v }; // the latest answer wins; it never touches `auto`
    guardar(e);
    revisar(e, lista.misionDe(clave));
  };

  const part = serverPart(qaAuto, (a) => {
    api = a;
    const cuerpos = new Map<number, Cuerpo>();
    const corre = () => CORRER_DESDE * (o.movimiento?.correr || fxToFloat(RUN_SPEED)) / TICK_HZ; // metres per tick
    a.onJoin((e) => { cuerpos.delete(e); });
    a.onPersona({ olvidar: (id) => { personas.delete(`g:${id}`); } });
    a.onLeave((e) => { cuerpos.delete(e); personas.delete(`e${e}`); });
    a.listen("cogibles", "cambio", (m) => {
      if (m.cosa !== "cubo-rojo" || m.que !== "cogida") return;
      const e = Number(m.quien);
      if ((cuerpos.get(e)?.andado ?? 0) > 0) visto(e, "primer-paso", "cogibles.cambio");
    });
    a.listen("teletransporte", "llega", (m) => { const e = Number(m.quien); visto(e, "teletransporte", "teletransporte.llega"); visto(e, "teletransporte-aspecto", "teletransporte.llega"); });
    a.listen("lucha", "golpe", (m) => { visto(Number(m.de), "efectos-golpe", "lucha.golpe"); });
    a.listen("lucha", "habilidad", (m) => { visto(Number(m.de), "efectos-golpe", "lucha.habilidad"); });
    // a blast is told to everyone within EXPLOSION_VER_M of it (the same radius the explosion feature uses): they all saw it
    a.listen("explosion", "explota", (m) => {
      for (const e of a.players()) { const p = a.position(e); if (p && Math.hypot(p.x - Number(m.x), p.z - Number(m.z)) <= EXPLOSION_VER_M) visto(e, "explosion-ver", "explosion.explota"); }
    });
    a.listen("trampolin", "lanza", (m) => { visto(Number(m.quien), "trampolin-saltar", "trampolin.lanza"); });
    a.listen("aspecto", "viste", (m) => { visto(Number(m.quien), "aspecto-cambiar", "aspecto.viste"); });
    a.listen("trepar", "corona", (m) => { visto(Number(m.quien), "trepar", "trepar.corona"); });
    // a turn or a scale the server accepted on a pinned thing (the state is read after the change: the pin is still on)
    a.listen("objetos", "hizo", (m) => { if ((m.gira === true || m.escala === true) && m.mueve !== true && a.estadoDe("objetos").get(String(m.id))?.fijado === true) visto(Number(m.quien), "editar-anclado", "objetos.hizo"); });
    // capsules: thrown (the event told to the thrower alone carries the capsule's id), fished at (a cast on a site named like a capsule), folded by its owner
    a.listen("capsulas", "desplegada", (m) => { const e = duenoDeCapsula(m.id); if (e !== null) visto(e, "capsulas-lanzar", "capsulas.desplegada"); });
    a.listen("pesca", "lanzado", (m) => { if (duenoDeCapsula(m.sitio) !== null) visto(Number(m.quien), "capsulas-usar", "pesca.lanzado"); });
    a.listen("capsulas", "plegada", (m) => { const e = duenoDeCapsula(m.id); if (e !== null && m.motivo === "recoger") visto(e, "capsulas-recoger", "capsulas.plegada"); });
    // the downed state: the person the server felled
    a.listen("gestos", "hecho", (m) => { if (String(m.gesto) === "aplaudir") visto(Number(m.quien), "gesto-aplaudir", "gestos.hecho"); });
    a.listen("derribado", "cae", (m) => { visto(Number(m.quien), "anim-derribado", "derribado.cae"); });
    a.listen("chat", "dicho", (m) => { visto(Number(m.quien), "chat", "chat.dicho"); });
    a.listen("impulso", "impulsa", (m) => { const e = Number(m.quien), c = cuerpos.get(e); if (c) c.dash = a.tick() + IMPULSO_TICKS; visto(e, "impulso", "impulso.impulsa"); });
    a.onTick((tick) => {
      // a speaker that plays is heard by whoever stands within its radius (an ambient one: by everyone); nothing runs while no speaker plays
      const altavoces = tick % 10 === 0 ? a.estadoDe("musica") : null;
      const suenan = altavoces ? altavoces.keys().map((k) => altavoces.get(k)).filter((s) => s && s.sonando === true) : [];
      for (const e of a.players()) {
        const p = a.position(e);
        if (!p) continue;
        const suelo = a.enSuelo(e);
        let c = cuerpos.get(e);
        if (!c) { cuerpos.set(e, c = { t0: tick, x: p.x, y: p.y, z: p.z, dy: 0, suelo, hay: false, andado: 0, corriendo: 0, hueco: 0, dash: 0, arco: false, avatar: null }); continue; }
        const dx = p.x - c.x, dz = p.z - c.z, dy = p.y - c.y, d = Math.hypot(dx, dz), antes = c;
        const salto = Math.abs(dy) >= SALTO_TICK_M || d >= SALTO_TICK_M; // moved by something else (a teleport, a put-back): no step of ours
        const empuje = tick <= antes.dash;
        if (!salto && !empuje) {
          if (antes.suelo && !suelo && dy >= SALTO_SUBE) { antes.arco = true; visto(e, "salto", "movimiento.salto"); }
          else if (!antes.suelo && !suelo && antes.arco && dy - antes.dy >= SALTO_AIRE) visto(e, "doble-salto", "movimiento.salto-aire");
          if (suelo) antes.arco = false;
          if (d >= corre()) { antes.corriendo++; antes.hueco = 0; if (antes.corriendo >= CORRER_S * TICK_HZ) visto(e, "correr", "movimiento.correr"); }
          else { if (++antes.hueco > 3) antes.corriendo = 0; if (d * TICK_HZ >= 0.3 && antes.andado < ANDAR_M) { antes.andado += d; if (antes.andado >= ANDAR_M) visto(e, "andar", "movimiento.andar"); } }
        }
        antes.x = p.x; antes.y = p.y; antes.z = p.z; antes.dy = salto ? 0 : dy; antes.suelo = suelo;
        if (suenan.some((s) => s!.ambiente === true || Math.hypot(p.x - Number(s!.x), p.z - Number(s!.z)) <= Number(s!.radio))) visto(e, "musica-altavoz", "musica.sonando");
        if (tick % 10 === 0) { // the person's own avatar: what the avatar feature shares for them, once the saved choice has come back
          const v = JSON.stringify(a.estadoDe("avatar").get(String(e)) ?? null);
          if (tick - antes.t0 < AVATAR_TRAS_TICKS || antes.avatar === null) antes.avatar = v;
          else if (v !== antes.avatar) { antes.avatar = v; visto(e, "avatar", "avatar.estado"); }
        }
      }
    });
  });

  return { part, veredicto, ficha: (k: string) => personas.get(k) };
}
