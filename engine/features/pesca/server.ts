// pesca — server part (v1). The server owns the whole cycle: cast → wait (3-12 s) → maybe one nibble → bite with a hook
// window → fight (tension vs progress at 20 Hz, telegraphed surges, a tired fish) → catch or escape. The page only sends
// lanzar / recoger { activo } / soltar and animates what it is told. One angler per spot (as Lakeside's `reserved`);
// others near see the float (lanzado / fin). What you caught is kept per guest in the store (I1 + S4), never per entity, and (v3) every fish also goes to the
// Inventario through our server-only `otorga` event.
// Randomness: the engine's seeded PRNG (core rngNext, mulberry32) with the feature's own state — never Math.random.
// Numbers and the tension/progress integration follow bridge-mind/tideline (MIT, src/gameplay/reelMinigame.js,
// src/fish/spawning.js), re-expressed for a 20 Hz server tick and a single fish table (features/pesca/peces.json).
import { quedan } from "../../packages/feature/src/descartes.ts";
import { sumaConTope } from "../../packages/feature/src/suma.ts";
import { rngNext } from "../../packages/core/src/index.ts";
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { pesca, CERCA_M, ESPERA_S, MORDISQUEO_EN, MORDISQUEO_P, MOTIVOS, PELEA, RAREZAS, VENTANA_POR_RAREZA, VENTANA_S } from "./feature.ts";
import { otorgaDeCaptura } from "./otorga.ts";
import { apagadaEn } from "../interruptor.ts"; // the world's switch
import { cercaAR, esAR, idAR, RADIO_SERVIDOR_AR_M } from "./ar.ts"; // PES2: a private pond for one person, for fishing in AR
import { instalarColocar } from "../colocar.ts"; // colocar: where the pond goes (shared with dardos)
import { vigilarPermiso } from "../interruptor.ts";
import type { Ganchos } from "../ganchos-capsulas.ts"; // CAP1: the box of capsules (a thrown capsule unfolds a temporary pond)
import type { EntornoMundo } from "../interruptor.ts";
import tabla from "./peces.json" with { type: "json" };
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { leerPeces } from "./esquema.ts"; // a world's own fish table (pesca.json `peces`)
import { capsulasPuestas, ganchosDelMundo } from "../ganchos-capsulas.ts";

export type Rareza = (typeof RAREZAS)[number];
export type Pez = { id: string; nombre: string; rareza: Rareza; peso: number; cm: [number, number]; fuerza: number; heft: number; aguante: number; arrancadas: [number, number]; /** v5: the fish's body colour as \"#RRGGBB\" (a world's own table; the house fish have none and keep the page's colours) */ color?: string };
/** A fish as rolled: the species with its own size in cm (not the species' range) and its strength scaled to that size. */
export type PezTirado = Omit<Pez, "cm"> & { cm: number };
export type Sitio = { id: string; nombre: string; x: number; z: number; y?: number; radio?: number };
/** The server's tick rate (Hz) and its length (s): the fight integrates with it. */
export const HZ = 20, DT = 1 / HZ;
/** The default spot of a world without its own pesca.json: north-east of the plaza, between the landmark pillars (r 18 and 27, every 15°) so none stands in the water (-z is north). */
export const SITIOS_DEFECTO: Sitio[] = [{ id: "estanque", nombre: "Estanque de la plaza", x: 18, z: -14, y: 0, radio: 4 }];
// i18n (5/5): the words a player READS from the fishing server, in English (the fallback) and Spanish. Same convention as
// misiones/formato.ts: a catalogue of our own (features may not import the client's t()); the language is the WORLD's
// (`idioma` of its ficha.json). An omitted language is Spanish (what every call said before); an unknown language, or a
// key missing in one language, reads the English text, never an empty one. `{x}` is filled from `vars`.
export const IDIOMA_PESCA = "es";
export const TEXTOS_PESCA: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    tarde: "It is gone: you took too long to reel in.", rota: "The line snapped! Too much tension.", escapa: "The fish got off the hook.",
    agotado: "The fish wore you out and left.", lejos: "You walked away from the water and the fish left.", desconectado: "You left.",
    apagada: "Fishing has been switched off in this world: you reel the rod in.",
    plegada: "The pond was folded back into its capsule: you reel the rod in.", ar_plegada: "Your AR pond is gone: you reel the rod in.",
    ar_apagada: "Fishing in AR is not switched on in this world.", ar_no: "You have no AR pond: put it down first.", ar_nombre: "Pond on your floor",
    si_apagada: "Fishing is switched off in this world.", sitio_no: "There is no fishing spot «{id}».",
    ya_pescando: "You are already fishing: reel in or let go of the rod first.", acercate: "Go closer to the water to fish at {nombre}.",
    ocupado: "Someone is already fishing there: wait until they finish.", no_lanzado: "You are not fishing: cast the rod at a fishing spot.",
    no_pescando: "You are not fishing.", sitio_defecto: "Fishing spot",
  },
  es: {
    tarde: "Se ha ido: tardaste en recoger.", rota: "¡El sedal se ha roto! Demasiada tensión.", escapa: "El pez se ha soltado del anzuelo.",
    agotado: "El pez te ha cansado y se ha ido.", lejos: "Te alejaste del agua y el pez se fue.", desconectado: "Te fuiste.",
    apagada: "La pesca se ha apagado en este mundo: recoges la caña.",
    plegada: "El estanque se ha plegado de nuevo en su cápsula: recoges la caña.", ar_plegada: "Tu estanque de realidad aumentada ya no está: recoges la caña.",
    ar_apagada: "La pesca en realidad aumentada no está activada en este mundo.", ar_no: "No tienes ningún estanque de realidad aumentada: ponlo primero.", ar_nombre: "Estanque en tu suelo",
    si_apagada: "La pesca está apagada en este mundo.", sitio_no: "No hay ningún sitio de pesca «{id}».",
    ya_pescando: "Ya estás pescando: recoge o suelta la caña antes.", acercate: "Acércate al agua para pescar en {nombre}.",
    ocupado: "Ahí ya pesca alguien: espera a que termine.", no_lanzado: "No estás pescando: lanza la caña en un sitio de pesca.",
    no_pescando: "No estás pescando.", sitio_defecto: "Sitio de pesca",
  },
};
/** The text for `clave` in `idioma` (fallback: English), with `{x}` filled from `vars`. Pure; never throws, never empty for a known key. */
export function textoPesca(idioma: string, clave: string, vars: Readonly<Record<string, string | number>> = {}): string {
  const t = TEXTOS_PESCA[idioma]?.[clave] ?? TEXTOS_PESCA.en[clave] ?? clave;
  return t.replace(/\{(\w+)\}/g, (_, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : `{${k}}`));
}

type Pelea = { pez: PezTirado; tension: number; progreso: number; recogiendo: boolean; t: number; arrancada: "no" | "aviso" | "si"; proxima: number; dura: number };
type Partida = { sitio: string; fase: "espera" | "picada" | "pelea"; t0: number; espera: number; mordisqueo: number; picadaEn: number; ventana: number; pez: PezTirado; pelea: Pelea | null };

/** Pure helpers (tests use them): a uniform in [0,1) from the engine's PRNG, a weighted pick, the size roll. */
export const azar = (rng: Uint32Array): number => rngNext(rng) / 4294967296;
export const entre = (rng: Uint32Array, a: number, b: number): number => a + azar(rng) * (b - a);
export function elegirPez(rng: Uint32Array, peces: readonly Pez[]): Pez {
  const total = peces.reduce((s, p) => s + p.peso, 0);
  let r = azar(rng) * total;
  for (const p of peces) { r -= p.peso; if (r < 0) return p; }
  return peces[peces.length - 1];
}
/** Roll one fish: species by weight, size skewed to small (tideline: random^1.8), strength grows with size (0.85-1.2 ×). */
export function tirarPez(rng: Uint32Array, peces: readonly Pez[]): PezTirado {
  const sp = elegirPez(rng, peces);
  const roll = Math.pow(azar(rng), 1.8), [a, b] = sp.cm;
  const cm = Math.round((a + (b - a) * roll) * 10) / 10, norm = (cm - a) / (b - a);
  return { ...sp, cm, fuerza: Math.round(sp.fuerza * (0.85 + 0.35 * norm) * 100) / 100 };
}
/** One 20 Hz step of the fight (tideline's reelMinigame numbers). Returns how it ended, or null while it goes on. */
export function pasoPelea(p: Pelea, dt: number): "captura" | "rota" | "escapa" | "agotado" | null {
  const R = PELEA;
  p.t += dt;
  const fuerza = p.pez.fuerza * (p.t > p.pez.aguante ? R.cansadoFactor : 1);
  const surge = p.arrancada === "si";
  if (p.recogiendo) {
    p.tension += dt * R.tensionSube * fuerza * (surge ? R.arrancadaRecoger : 1);
    p.progreso += dt * (R.progresoSube / p.pez.heft) * (surge ? 0.55 : 1);
  } else {
    p.tension -= dt * R.tensionBaja * (surge ? 0.45 : 1);
    if (surge) p.tension += dt * R.arrancadaDescanso * fuerza;
    p.progreso -= dt * R.progresoBaja * fuerza * (surge ? 1.5 : 0.9);
  }
  if (p.tension >= 100) return "rota";
  if (p.progreso <= 0 && p.t > R.gracia) return "escapa";
  if (p.t > R.maximo) return "agotado";
  p.tension = Math.max(0, Math.min(100, p.tension));
  if (p.progreso >= 100) return "captura";
  return null;
}

const enMundo: WorldPart = {
  files: ["pesca.json", "capsulas.json"],
  load: (w) => {
    // pesca.json: the world's fishing spots (none = the house's); `peces` REPLACES the house table and is read strictly (a wrong one is not
    // used at all and every issue is logged); `ar` (PES2): a person may put a private pond on their real floor in AR.
    const crudo = w.read("pesca.json") as { sitios?: unknown; peces?: unknown; ar?: unknown } | null | undefined;
    const ar = crudo?.ar === true;
    const leidos = crudo && typeof crudo === "object" && crudo.peces !== undefined ? leerPeces(crudo) : null;
    if (leidos && !leidos.ok) w.log(`[mundo] pesca.json no se usa (estanque y peces de la casa): ${leidos.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
    const peces = leidos?.ok ? leidos.value : undefined;
    const sitios = leidos && !leidos.ok ? undefined : crudo?.sitios;
    if (crudo !== undefined && !Array.isArray(sitios) && (leidos === null || (leidos.ok && sitios !== undefined))) w.log(`[mundo] pesca.json no tiene una lista "sitios" (uso el estanque de la casa): ${JSON.stringify(crudo).slice(0, 160)}`);
    const conCapsulas = capsulasPuestas(w.read("capsulas.json")); // the box hands this piece its kit, so it is rebuilt whenever the box can be on
    return Array.isArray(sitios) || peces || w.language !== undefined || w.io.escribir || conCapsulas || ar ? crearPesca({ sitios: Array.isArray(sitios) ? sitios as Sitio[] : undefined, peces: peces as Pez[] | undefined, idioma: w.language, io: w.io, ganchos: ganchosDelMundo(w), ar }) : undefined;
  },
};
export const crearPesca = (opts: { sitios?: Sitio[]; peces?: Pez[]; semilla?: number; /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string; /** the world's folder (colocar saves the pond into pesca.json); none = it lasts until restart */ io?: EntornoMundo; alturaSuelo?: (x: number, z: number) => number | undefined; /** CAP1: the world's box of capsules: the pond is a capsule kit («estanque») */ ganchos?: Ganchos; /** PES2: this world lets a person put a private pond on their real floor in AR (pesca.json `"ar": true`); off = nothing of it exists */ ar?: boolean } = {}) => serverPart(pesca, (api: ServerApi) => {
  const idioma = opts.idioma ?? IDIOMA_PESCA;
  const tx = (clave: string, vars?: Record<string, string | number>) => textoPesca(idioma, clave, vars);
  const peces: Pez[] = quedan("pesca.json", "peces", opts.peces ?? (tabla as unknown as { peces: Pez[] }).peces, (p) => RAREZAS.includes(p.rareza) && p.peso > 0 && p.cm[0] < p.cm[1]);
  if (!peces.length) { api.log("pesca: la tabla de peces está vacía; la función no hace nada"); return; }
  const rng = new Uint32Array([(opts.semilla ?? 0x5e5ca) >>> 0]);
  const partidas = new Map<number, Partida>();
  const sitios = new Map<string, Sitio>();

  // the spots: a world's pesca.json or the house default; one state entry each (a thing of the world, with a card)
  const lista = quedan("pesca.json", "sitios", opts.sitios ?? SITIOS_DEFECTO, (s) => /^[a-z0-9-]{1,16}$/.test(String(s.id)) && !esAR(String(s.id)) && Number.isFinite(s.x) && Number.isFinite(s.z));
  for (const s of lista) {
    const v: Msg = { nombre: String(s.nombre || tx("sitio_defecto")).slice(0, 60), x: s.x, y: s.y ?? 0, z: s.z, radio: s.radio ?? 3, ocupado: false };
    if (api.state.set(s.id, v, { at: { x: s.x, z: s.z } })) sitios.set(s.id, s); else api.log(`pesca: el sitio «${s.id}» no cabe en el esquema y no se pone`);
  }
  api.log(`pesca: ${sitios.size} sitio(s), ${peces.length} pez/peces en la tabla`);
  vigilarPermiso(api);

  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: e }); };
  // PES2: a private pond per person (fishing in AR), kept in memory only: not in the state (nobody else sees it), never saved
  const privados = new Map<number, Sitio>();
  const sitioDe = (e: number, id: string): Sitio | undefined => (esAR(id) ? (id === idAR(e) ? privados.get(e) : undefined) : sitios.get(id));
  const cercaDe = (e: number, id: string): boolean => { if (!esAR(id)) return api.within(e, id); const s = privados.get(e), p = api.position(e); return !!s && !!p && cercaAR(s, p); };
  /** Who hears of a cast or an end: a private pond only its owner; a world's spot, everyone near. */
  const alcance = (id: string, e: number, s: Sitio) => (esAR(id) ? { to: e } : { near: { x: s.x, z: s.z }, radius: CERCA_M });
  const dispuesta = (): boolean => opts.ar === true && !apagada();
  const decirAR = (e: number) => { const s = privados.get(e); api.emit("ar", { disponible: dispuesta(), activo: !!s, sitio: s ? s.id : "", radio: s ? s.radio ?? RADIO_SERVIDOR_AR_M : 0 }, { to: e }); };
  const quitarAR = (e: number, motivo: (typeof MOTIVOS)[number] = "plegada") => { if (!privados.has(e)) return; if (partidas.has(e)) terminar(e, "escape", motivo); privados.delete(e); decirAR(e); };
  // f2: the world's switch (features/funciones: state «pesca» { activa, fija }; no entry = on, as before). The server decides: off refuses every action…
  const apagada = () => apagadaEn(api, "pesca");
  const SI_APAGADA = tx("si_apagada");
  const ocupar = (id: string, si: boolean) => { const v = api.state.get(id); const s = sitios.get(id); if (v && s) api.state.set(id, { ...v, ocupado: si }, { at: { x: s.x, z: s.z } }); };
  const EN_CESTA = pesca.events!.cesta.fields, TOTAL = pesca.events!.captura.fields.total;
  const cesta = (e: number) => {
    const w = api.who(e); if (!w) return;
    const c = (api.store.get(`c:${w.id}`) as { peces?: Record<string, { n: number; mejor: number; nombre: string }> } | undefined)?.peces ?? {};
    let peces = 0, mejor = "", mejorCm = 0;
    for (const r of Object.values(c)) { peces = sumaConTope(EN_CESTA.peces, peces, r.n); if (r.mejor > mejorCm) { mejorCm = r.mejor; mejor = r.nombre; } }
    api.emit("cesta", { peces, clases: sumaConTope(EN_CESTA.clases, Object.keys(c).length), mejor, mejorCm }, { to: e });
  };
  const anotar = (e: number, pez: PezTirado): number => {
    const w = api.who(e); if (!w) return 1;
    const k = `c:${w.id}`, c = (api.store.get(k) as { peces?: Record<string, { n: number; mejor: number; nombre: string }> } | undefined) ?? { peces: {} };
    const r = c.peces![pez.id] ?? { n: 0, mejor: 0, nombre: pez.nombre };
    r.n = sumaConTope(TOTAL, r.n, 1); r.mejor = Math.max(r.mejor, pez.cm); c.peces![pez.id] = r;
    api.store.set(k, c);
    return Object.values(c.peces!).reduce((s, x) => sumaConTope(TOTAL, s, x.n), 0);
  };
  const terminar = (e: number, resultado: "captura" | "escape" | "suelto", motivo?: (typeof MOTIVOS)[number]) => {
    const p = partidas.get(e); if (!p) return;
    partidas.delete(e);
    ocupar(p.sitio, false);
    if (motivo) api.emit("escape", { motivo, texto: tx(esAR(p.sitio) && motivo === "plegada" ? "ar_plegada" : motivo) }, { to: e });
    const s = sitioDe(e, p.sitio) ?? { id: p.sitio, nombre: "", x: 0, z: 0 };
    const pez = resultado === "captura" ? { pez: p.pez.nombre, cm: p.pez.cm, rareza: p.pez.rareza, color: p.pez.color ?? "" } : {}; // v2: the neighbours see the fish in the hand (v5: in its own colour)
    api.emit("fin", { quien: e, sitio: p.sitio, resultado, ...pez }, alcance(p.sitio, e, s));
  };

  // …and closes what was running when the switch goes off: whoever fished loses the float with a clear line (no catch, nothing stored, no `otorga`); the spot is free again
  api.listen("funciones", "cambiada", (m) => {
    if (m.funcion !== "pesca" || !apagada()) return;
    for (const e of [...partidas.keys()]) terminar(e, "escape", "apagada");
    for (const e of [...privados.keys()]) quitarAR(e, "apagada"); // PES2: the private ponds go with it
  });
  // colocar: whoever may switch pieces on says where the pond goes (a new one, or moving one); the server checks the spot and saves pesca.json
  instalarColocar<Sitio>(api, {
    pieza: "pesca", cosa: "el estanque", nombreNuevo: tx("sitio_defecto"), idBase: "estanque", fichero: "pesca.json", esquema: "numinia-engine/pesca@1", io: opts.io, sitios, alturaSuelo: opts.alturaSuelo,
    crear: (id, x, z, y) => ({ id, nombre: tx("sitio_defecto"), x, z, y, radio: 4 }),
    ganchos: opts.ganchos, kit: "estanque", alPlegar: (s) => { for (const [e, p] of [...partidas]) if (p.sitio === s.id) terminar(e, "escape", "plegada"); }, // CAP1: folding a capsule pond ends the cast on it
    publicar: (s) => api.state.set(s.id, { nombre: String(s.nombre || tx("sitio_defecto")).slice(0, 60), x: s.x, y: s.y ?? 0, z: s.z, radio: s.radio ?? 3, ocupado: api.state.get(s.id)?.ocupado === true }, { at: { x: s.x, z: s.z } }),
    apagada, textoApagada: SI_APAGADA,
  }, lista);
  api.onIdentify((e) => cesta(e));
  api.onLeave((e) => { terminar(e, "escape"); privados.delete(e); });

  api.on("lanzar", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    const id = String(m.sitio), s = sitioDe(e, id);
    if (!s) return rechazar(e, tx(esAR(id) ? "ar_no" : "sitio_no", { id }));
    if (partidas.has(e)) return rechazar(e, tx("ya_pescando"));
    if (!cercaDe(e, id)) return rechazar(e, tx("acercate", { nombre: s.nombre }));
    if (!esAR(id) && api.state.get(id)?.ocupado) return rechazar(e, tx("ocupado"));
    rng[0] = (rng[0] ^ Math.imul(api.tick() + 1, 0x9e3779b1)) >>> 0; // mix the tick in: another cast, another wait (still replayable)
    const espera = Math.round(entre(rng, ESPERA_S[0], ESPERA_S[1]) * HZ);
    const pez = tirarPez(rng, peces);
    partidas.set(e, { sitio: id, fase: "espera", t0: api.tick(), espera, mordisqueo: azar(rng) < MORDISQUEO_P ? Math.round(espera * MORDISQUEO_EN) : -1, picadaEn: -1, ventana: Math.round(VENTANA_S * VENTANA_POR_RAREZA[pez.rareza] * HZ), pez, pelea: null });
    ocupar(id, true);
    api.emit("lanzado", { quien: e, sitio: id, x: s.x, y: s.y ?? 0, z: s.z }, alcance(id, e, s));
  });

  // PES2: put (or take back) my private pond for fishing in AR. It sits at my own place in the world (the server's position, never a
  // number the page sends), is seen by nobody else, and is gone when I leave AR, walk off, leave the world or the piece is switched off.
  api.on("estanqueAR", (e, m) => {
    if (m.activo !== true) { if (!privados.has(e)) return decirAR(e); return quitarAR(e); }
    if (apagada()) return rechazar(e, SI_APAGADA);
    if (!dispuesta()) return rechazar(e, tx("ar_apagada"));
    if (privados.has(e)) return decirAR(e); // already there: say it again (a page that missed the first answer)
    if (partidas.has(e)) return rechazar(e, tx("ya_pescando"));
    const p = api.position(e); if (!p) return;
    privados.set(e, { id: idAR(e), nombre: tx("ar_nombre"), x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, y: Math.round(p.y * 100) / 100, radio: RADIO_SERVIDOR_AR_M });
    decirAR(e);
  });
  api.onJoin((e) => decirAR(e));
  api.onIdentify((e) => decirAR(e));

  api.on("recoger", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    const p = partidas.get(e);
    if (!p) return rechazar(e, tx("no_lanzado"));
    const activo = !!m.activo;
    if (p.fase === "picada" && activo) {
      p.fase = "pelea";
      const [a, b] = p.pez.arrancadas;
      p.pelea = { pez: p.pez, tension: PELEA.tensionInicial, progreso: PELEA.progresoInicial, recogiendo: true, t: 0, arrancada: "no", proxima: entre(rng, a, b) * 0.7, dura: 0 };
      api.emit("pelea", { pez: p.pez.nombre, fuerza: p.pez.fuerza }, { to: e });
      return;
    }
    if (p.fase === "pelea" && p.pelea) p.pelea.recogiendo = activo;
    // while waiting, pressing does nothing: the fish decides (tideline asks for a long hold to retrieve; `soltar` does that here)
  });

  api.on("soltar", (e) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    const p = partidas.get(e);
    if (!p) return rechazar(e, tx("no_pescando"));
    if (p.fase === "pelea") return terminar(e, "escape", "escapa");
    api.emit("recogida", {}, { to: e });
    terminar(e, "suelto");
  });

  api.onTick((t) => {
    for (const [e, p] of partidas) {
      if (t % 10 === 0 && !cercaDe(e, p.sitio)) { terminar(e, "escape", "lejos"); continue; }
      const dt = t - p.t0;
      if (p.fase === "espera") {
        if (dt === p.mordisqueo) api.emit("mordisqueo", { sitio: p.sitio }, { to: e });
        if (dt >= p.espera) { p.fase = "picada"; p.picadaEn = t; api.emit("picada", { sitio: p.sitio, ventana: p.ventana / HZ }, { to: e }); }
      } else if (p.fase === "picada") {
        if (t - p.picadaEn > p.ventana) terminar(e, "escape", "tarde");
      } else if (p.pelea) {
        const f = p.pelea;
        // surges: calm → telegraphed (aviso) → active (si) → calm, spaced by the fish's `arrancadas`; a tired fish spaces them more
        f.proxima -= DT;
        if (f.arrancada === "no" && f.proxima <= 0) { f.arrancada = "aviso"; f.dura = PELEA.aviso; }
        else if (f.arrancada === "aviso" && (f.dura -= DT) <= 0) { f.arrancada = "si"; f.dura = entre(rng, PELEA.arrancadaDura[0], PELEA.arrancadaDura[1]); }
        else if (f.arrancada === "si" && (f.dura -= DT) <= 0) { f.arrancada = "no"; const [a, b] = f.pez.arrancadas; f.proxima = entre(rng, a, b) * (f.t > f.pez.aguante ? 1.6 : 1); }
        const fin = pasoPelea(f, DT);
        if (fin === "captura") {
          // v3: the fish goes to the Inventario (inventario hears our `otorga`; it answers whether it kept it — a full Reserva says no)
          const guardado = api.emit("otorga", otorgaDeCaptura(e, f.pez), "server") > 0;
          const total = anotar(e, f.pez);
          api.emit("captura", { pez: f.pez.nombre, cm: f.pez.cm, rareza: f.pez.rareza, total, guardado, color: f.pez.color ?? "" }, { to: e });
          cesta(e);
          terminar(e, "captura");
        } else if (fin) terminar(e, "escape", fin);
        else if (t % 2 === 0) api.emit("tension", { tension: Math.round(f.tension), progreso: Math.round(Math.max(0, f.progreso)), arrancada: f.arrancada }, { to: e });
      }
    }
  });
}, enMundo);

export default crearPesca();
