// colocar — choose WHERE an activity goes (darts board, fishing pond, whatever comes next). ONE shared piece (rule R-1): each activity
// declares the same verb `colocar` and calls `instalarColocar` from its server; its page reuses apps/plaza/colocar.ts.
// The page only says WHERE (a point; from a pointer, a tap, a VR ray, the keyboard «aquí» or later a thrown capsule: the verb does not care);
// the SERVER decides: who may (the same permission as the switch, features/interruptor.ts), whether the spot is valid (the pure
// `validarSitio` below) and it saves the site into the world's own file with the same pattern as dados (`guardarEnMundo`).
// Pure part first (no engine, no DOM, tests use it), then the server glue. Recipe: docs/extender/colocar.md.
import { NO_PUEDE, guardarEnMundo, puedeInterruptor } from "./interruptor.ts";
import type { EntornoMundo } from "./interruptor.ts";
import type { Msg, ServerApi } from "../packages/feature/src/index.ts";
import { explica } from "../packages/feature/src/index.ts";
import type { Ganchos } from "./ganchos-capsulas.ts";

/** «Aquí» = this far in front of you (m), the site facing you. */
export const DISTANCIA_DELANTE_M = 3;
/** The least distance (m) between two placed activities (any pieces), measured centre to centre. */
export const SEPARACION_MIN_M = 6;
/** The least distance (m) between a site and any person (the placer included: nobody gets a board on their own feet). */
export const PERSONA_MIN_M = 1.2;
/** The world's half-width (m) the state can hold (the `x`/`z` range of the activities' state). */
export const LIMITE_M = 2000;
/** The steepest ground (m of height difference within one metre of the point) the server accepts, when it knows the height. */
export const DESNIVEL_MAX_M = 0.5;
/** How many sites one piece may have. */
export const SITIOS_MAX = 12;
/** CAP1: the id of a site a thrown capsule unfolded (features/capsulas) starts with this. Such a site is TEMPORARY: it is never saved in the
 *  world's file, `colocar` never moves it and it counts for nothing in SITIOS_MAX; the capsule folds it, or the restart forgets it. */
export const PREFIJO_CAPSULA = "cap-";
export const esDeCapsula = (id: string): boolean => id.startsWith(PREFIJO_CAPSULA);

export type Punto = { x: number; z: number };
export type Otro = Punto & { id: string };
export type ContextoColocar = {
  /** Where every person is now. */
  personas: readonly Punto[];
  /** Every activity already placed (every piece), but not the one being moved. */
  otros: readonly Otro[];
  /** Half-width of the world (m); default LIMITE_M. */
  limite?: number;
  /** The ground height at a point, when the server knows it (a world with relief); none = flat ground is assumed. */
  alturaSuelo?: (x: number, z: number) => number | undefined;
  /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string;
};
export type ResultadoColocar = { ok: true; x: number; z: number } | { ok: false; motivo: "fuera" | "persona" | "cerca" | "desnivel" | "punto"; texto: string };

/** Spanish when the world's language is omitted or «es»; English otherwise. */
const enIdioma = (idioma: string | undefined) => (es: string, en: string): string => (idioma === undefined || idioma === "es" ? es : en);
const r2 = (v: number): number => Math.round(v * 100) / 100;
const grados = (a: number): number => { const m = ((a + 180) % 360 + 360) % 360 - 180; return Math.round(m * 10) / 10; };

/** «Aquí»: the point `dist` m in front of someone standing at `pos` and facing `mira` (degrees: 0 = towards +z, 90 = towards +x), and the
 *  rumbo a board put there takes so it faces them (the opposite way). Pure. */
export function delanteDe(pos: Punto, mira: number, dist: number = DISTANCIA_DELANTE_M): { x: number; z: number; rumbo: number } {
  const a = ((Number.isFinite(mira) ? mira : 0) * Math.PI) / 180;
  return { x: r2(pos.x + Math.sin(a) * dist), z: r2(pos.z + Math.cos(a) * dist), rumbo: grados((Number.isFinite(mira) ? mira : 0) + 180) };
}

/** May an activity stand at (x, z)? Inside the world, not on top of a person, at least SEPARACION_MIN_M from another activity and (when the
 *  height is known) on flat ground. The text says how to fix it. Pure. */
export function validarSitio(x: number, z: number, c: ContextoColocar): ResultadoColocar {
  const tx = enIdioma(c.idioma);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, motivo: "punto", texto: tx("Ese punto no es válido: elige un sitio del suelo.", "That point is not valid: choose a spot on the ground.") };
  const L = c.limite ?? LIMITE_M;
  if (Math.abs(x) > L || Math.abs(z) > L) return { ok: false, motivo: "fuera", texto: tx(`Ese punto está fuera del mundo (a más de ${L} m del centro): elige uno dentro.`, `That point is outside the world (more than ${L} m from the centre): choose one inside.`) };
  for (const p of c.personas) if (Math.hypot(p.x - x, p.z - z) < PERSONA_MIN_M) return { ok: false, motivo: "persona", texto: tx("Hay alguien justo ahí: elige otro punto, o pide que se aparte.", "Someone is standing right there: choose another point, or ask them to move.") };
  for (const o of c.otros) if (Math.hypot(o.x - x, o.z - z) < SEPARACION_MIN_M) return { ok: false, motivo: "cerca", texto: tx(`Demasiado cerca de «${o.id}»: déjalo al menos a ${SEPARACION_MIN_M} m de otra actividad.`, `Too close to «${o.id}»: leave at least ${SEPARACION_MIN_M} m to another activity.`) };
  const h = c.alturaSuelo;
  if (h) {
    const centro = h(x, z);
    if (centro !== undefined) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = h(x + dx, z + dz); if (v !== undefined && Math.abs(v - centro) > DESNIVEL_MAX_M) return { ok: false, motivo: "desnivel", texto: tx("Ahí el suelo está inclinado: elige un sitio llano.", "The ground slopes there: choose a flat spot.") }; }
  }
  return { ok: true, x: r2(x), z: r2(z) };
}

/** A free id of the form base, base-2, base-3… (≤ 16 characters, [a-z0-9-]). Pure. */
export function idLibre(base: string, usados: Iterable<string>): string {
  const u = new Set(usados), b = base.slice(0, 12);
  if (!u.has(b)) return b;
  for (let i = 2; i < 1000; i++) { const id = `${b}-${i}`; if (!u.has(id)) return id; }
  return `${b}-${u.size + 1}`;
}

// ---- what every piece declares (spread into its `intents` / `events`) ----
const X = { kind: "fixed", min: -LIMITE_M, max: LIMITE_M, step: 0.01, default: 0 } as const;
export const CAMPOS_COLOCAR = {
  sitio: { kind: "text", maxBytes: 16 }, x: X, z: X,
  rumbo: { kind: "fixed", min: -180, max: 180, step: 0.1, default: 0 }, conRumbo: { kind: "bool", default: false },
  aqui: { kind: "bool", default: false }, nuevo: { kind: "bool", default: false },
} as const;
export const intentColocar = (que: string, spoken: string) => ({
  describe: `Poner o mover ${que} del mundo donde elijas (x, z en metros). Solo quien puede encender piezas (quien dirige, quien manda o quien lleva el báculo). Sin \`sitio\`: mueve el primero y, si aún no hay ninguno, crea uno; con \`nuevo\` crea otro; con \`sitio\`: mueve ese. \`aqui\`: ignora x y z y lo pone ${DISTANCIA_DELANTE_M} m delante de ti, mirándote (\`rumbo\` = hacia dónde miras, en grados: 0 mira a +z, 90 a +x). \`conRumbo\`: \`rumbo\` es hacia dónde mira su cara (solo las que tienen cara). El servidor comprueba el punto (dentro del mundo, nadie encima, a ${SEPARACION_MIN_M} m de otra actividad, suelo llano) y lo guarda en el fichero del mundo.`,
  spoken, fields: explica(CAMPOS_COLOCAR, { sitio: "id del sitio a mover; vacío = el primero (su clave en el estado)", x: "x en metros (este-oeste)", z: "z en metros (norte-sur)", rumbo: "en grados: 0 = +z, 90 = +x; con conRumbo, la cara (solo la diana; el estanque lo ignora); con aqui, hacia dónde miras", conRumbo: "true = usar rumbo como la cara; solo piezas con cara (la diana); el estanque lo ignora", aqui: "true = ignorar x, z y ponerlo delante de ti", nuevo: "true = crear otro en vez de mover" }), rate: { perSecond: 1, burst: 3 },
});
export const eventoColocado = {
  describe: "Se ha puesto o movido una actividad (solo a quien lo pidió; los demás ven el sitio nuevo en el estado compartido): cuál, dónde y una frase.",
  fields: { sitio: { kind: "text", maxBytes: 16 }, x: X, z: X, nuevo: { kind: "bool", default: false }, texto: { kind: "text", maxBytes: 120 } },
  announce: { text: "{texto}", sound: "suave", importance: 1 },
} as const;
export const eventoPermiso = { describe: "A ti solo: si puedes encender y apagar piezas del mundo y colocarlas (quien dirige o manda). Con eso la página muestra o no «Colocar aquí».", fields: { encender: { kind: "bool" } }, announce: "silent" } as const;

// ---- server glue ----
/** Everything a piece lends the shared verb. `S` is the piece's own site type (it keeps whatever else it has: radio, duel flags…). */
export type PiezaColocable<S extends { id: string; nombre: string; x: number; z: number; y?: number; rumbo?: number }> = {
  /** The key of the piece's switch and its feature id: «dardos», «pesca». */
  pieza: string;
  /** What a person reads: «la diana» / «el estanque» (with its article), and the name a new site gets. */
  cosa: string; nombreNuevo: string; idBase: string;
  /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string;
  /** `cosa` as an English refusal reads it («the board»); used when `idioma` is not Spanish. */
  cosaEn?: string;
  fichero: string; esquema: string; io?: EntornoMundo;
  /** The sites now (the server's map; this glue updates it). */
  sitios: Map<string, S>;
  /** Make a new site of the piece at a point. */
  crear(id: string, x: number, z: number, y: number, rumbo: number | undefined): S;
  /** Show (or move) the site in the shared state; false = it does not fit. */
  publicar(s: S): boolean;
  apagada(): boolean; textoApagada: string;
  /** May this piece's face be turned (a board has one, a pond has not). */
  conCara?: boolean;
  alturaSuelo?: (x: number, z: number) => number | undefined;
  /** CAP1: a capsule folds one of this piece's temporary sites: end whatever runs on it (a cast, a turn, a duel). Called BEFORE the site goes. */
  alPlegar?(s: S): void;
  /** CAP1: the world's box of capsules (features/capsulas) and the kind of capsule this piece fills («estanque», «diana»). With both, a thrown
   *  capsule can unfold a temporary site of this piece (never saved, never moved by `colocar`) and fold it back. */
  ganchos?: Ganchos; kit?: string;
};
const NO_PUEDE_COLOCAR = NO_PUEDE.replace("Encender o apagar una pieza del mundo", "Poner o mover una pieza del mundo");

/** Install the verb `colocar` on a piece's server. `lista` is the array that is saved (the world's file `sitios`); returns the function that sets a site (a spot from any source). */
export function instalarColocar<S extends { id: string; nombre: string; x: number; z: number; y?: number; rumbo?: number }>(api: ServerApi, c: PiezaColocable<S>, lista: S[]): (e: number, m: Msg) => void {
  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: motivo.slice(0, 160) }, { to: e }); };
  const tx = enIdioma(c.idioma), cosaEn = c.cosaEn ?? "that piece";
  // CAP1: the sites a capsule unfolded are temporary: they are not «the piece's sites» for moving, counting or saving
  const fijos = (): S[] => [...c.sitios.values()].filter((s) => !esDeCapsula(s.id));
  const hacer = (e: number, m: Msg): void => {
    if (c.apagada()) return rechazar(e, c.textoApagada);
    if (!puedeInterruptor(api, e)) return rechazar(e, tx(NO_PUEDE_COLOCAR, "Putting or moving a piece of the world is for whoever directs here (the rituals permission or the Director's staff) or runs the world."));
    const yo = api.position(e);
    if (!yo) return;
    const id0 = String(m.sitio ?? ""), nuevo = m.nuevo === true;
    let destino: S | undefined;
    if (id0) {
      if (esDeCapsula(id0)) return rechazar(e, tx(`Ese sitio es de una cápsula: se pliega con ella (quien la lanzó la recoge), no se mueve.`, `That site belongs to a capsule: it folds with it (whoever threw it picks it up), it cannot be moved.`));
      destino = c.sitios.get(id0);
      if (!destino) return rechazar(e, tx(`No hay ${c.cosa} «${id0.slice(0, 16)}»: ${fijos().length ? `las que hay son ${fijos().map((s) => s.id).join(", ")}` : "aún no hay ninguna; llama a colocar sin sitio para crear la primera"}.`, `There is no site «${id0.slice(0, 16)}»: ${fijos().length ? `the ones there are: ${fijos().map((s) => s.id).join(", ")}` : "there is none yet; call colocar without sitio to create the first"}.`));
    }
    else if (!nuevo) destino = fijos()[0];
    if (!destino && fijos().length >= SITIOS_MAX) return rechazar(e, tx(`Ya hay ${SITIOS_MAX} ${c.cosa.replace(/^(la|el|las|los) /, "")}: mueve una de las que hay (di su sitio).`, `There are already ${SITIOS_MAX} sites: move one of them (name its sitio).`));
    if (destino && api.state.get(destino.id)?.ocupado === true) return rechazar(e, tx(`Ahora mismo hay alguien usando ${c.cosa}: espera a que termine para moverla.`, `Someone is using ${cosaEn} right now: wait until they finish to move it.`));
    // the point: given, or «here» = in front of the person (rumbo = the way they face)
    let x = Number(m.x), z = Number(m.z), rumbo: number | undefined = m.conRumbo === true ? Number(m.rumbo) : undefined;
    if (m.aqui === true) { const d = delanteDe(yo, Number(m.rumbo) || 0); x = d.x; z = d.z; rumbo = d.rumbo; }
    const otros: Otro[] = [];
    for (const f of ["dardos", "pesca", "canasta"]) {
      const est = f === c.pieza ? null : api.estadoDe(f);
      if (est) for (const k of est.keys()) { const v = est.get(k); if (v && Number.isFinite(Number(v.x)) && Number.isFinite(Number(v.z))) otros.push({ id: k, x: Number(v.x), z: Number(v.z) }); }
    }
    for (const s of c.sitios.values()) if (s !== destino) otros.push({ id: s.id, x: s.x, z: s.z });
    const personas = api.players().flatMap((q) => { const p = api.position(q); return p ? [{ x: p.x, z: p.z }] : []; });
    const r = validarSitio(x, z, { personas, otros, alturaSuelo: c.alturaSuelo, idioma: c.idioma });
    if (!r.ok) return rechazar(e, r.texto);
    const y = c.alturaSuelo?.(r.x, r.z) ?? destino?.y ?? 0;
    const previo = destino ? { ...destino } : undefined;
    const hecho: S = destino
      ? { ...destino, x: r.x, z: r.z, y: Math.round(y * 100) / 100, ...(c.conCara && rumbo !== undefined && Number.isFinite(rumbo) ? { rumbo: grados(rumbo) } : {}) }
      : { ...c.crear(idLibre(c.idBase, c.sitios.keys()), r.x, r.z, Math.round(y * 100) / 100, c.conCara && rumbo !== undefined && Number.isFinite(rumbo) ? grados(rumbo) : undefined) };
    // save first (a refusal changes nothing), then apply live
    const nueva = destino ? fijos().map((s) => (s === destino ? hecho : s)) : [...fijos(), hecho];
    const fallo = guardarEnMundo(c.io, c.fichero, c.esquema, { sitios: nueva }, api.log);
    if (fallo && fallo !== "sin carpeta") return rechazar(e, fallo);
    if (!c.publicar(hecho)) return rechazar(e, tx(`No he podido poner ${c.cosa} ahí: el punto no cabe en el estado del mundo.`, `I could not put ${cosaEn} there: the point does not fit in the world's state.`));
    c.sitios.set(hecho.id, hecho);
    lista.length = 0; lista.push(...fijos());
    api.log(`${c.pieza}: «${hecho.id}» ${previo ? `de (${previo.x}, ${previo.z}) a` : "nuevo en"} (${hecho.x}, ${hecho.z})${fallo ? " (sin carpeta: dura hasta reiniciar)" : ""}`);
    api.emit("colocado", { sitio: hecho.id, x: hecho.x, z: hecho.z, nuevo: !previo, texto: previo ? `He movido ${c.cosa} a (${hecho.x}, ${hecho.z}).` : `He puesto ${c.cosa} en (${hecho.x}, ${hecho.z}).` }, { to: e });
  };
  api.on("colocar", hacer);
  // CAP1: a restart forgets the temporary sites of a capsule (the saved state may still hold them)
  for (const k of api.state.keys()) if (esDeCapsula(k)) api.state.delete(k);
  if (c.ganchos && c.kit) {
    c.ganchos.poner({
      tipo: c.kit,
      desplegar: (p) => {
        if (!esDeCapsula(p.id)) return { ok: false, texto: tx(`El id «${p.id}» no es de una cápsula (empieza por «${PREFIJO_CAPSULA}»).`, `The id «${p.id}» is not a capsule's (those start with «${PREFIJO_CAPSULA}»).`) };
        if (c.apagada()) return { ok: false, texto: c.textoApagada };
        if (c.sitios.has(p.id)) return { ok: false, texto: tx(`«${p.id}» ya está desplegado.`, `«${p.id}» is already unfolded.`) };
        const y = r2(Number.isFinite(p.y) ? p.y : (c.alturaSuelo?.(p.x, p.z) ?? 0)); // the box read the ground already
        const s = c.crear(p.id, r2(p.x), r2(p.z), y, c.conCara ? grados(p.rumbo) : undefined);
        if (!c.publicar(s)) return { ok: false, texto: tx(`No he podido poner ${c.cosa} ahí: el punto no cabe en el estado del mundo.`, `I could not put ${cosaEn} there: the point does not fit in the world's state.`) };
        c.sitios.set(s.id, s);
        return { ok: true, y };
      },
      plegar: (id) => {
        const s = c.sitios.get(id);
        if (!s || !esDeCapsula(id)) return;
        c.alPlegar?.(s); // before it goes: whatever ran on it still finds its site
        c.sitios.delete(id); api.state.delete(id);
      },
      existe: (id) => c.sitios.has(id) && api.state.get(id) !== undefined,
      disponible: () => !c.apagada(),
      ocupada: (id) => api.state.get(id)?.ocupado === true,
    });
  }
  return hacer;
}

// ---- the page's side (pure): the message a controller sends ----
export type OpcionesColocar = { sitio?: string; nuevo?: boolean; rumbo?: number };
const c3 = (v: number): number => Math.round(Math.max(-LIMITE_M, Math.min(LIMITE_M, Number.isFinite(v) ? v : 0)) * 100) / 100;
/** The body of `colocar` for a point from ANY source (pointer, tap, VR ray, capsule). `rumbo` = the way the board's face looks (only pieces with a face use it). Pure. */
export function cuerpoColocar(x: number, z: number, o: OpcionesColocar = {}): Msg {
  return { sitio: o.sitio ?? "", x: c3(x), z: c3(z), ...(o.rumbo !== undefined && Number.isFinite(o.rumbo) ? { conRumbo: true, rumbo: grados(o.rumbo) } : {}), nuevo: o.nuevo === true };
}
/** The body of `colocar` for «here»: `mira` = the way the person faces (degrees, 0 = towards +z). Pure. */
export const cuerpoColocarAqui = (mira: number, o: Omit<OpcionesColocar, "rumbo"> = {}): Msg => ({ sitio: o.sitio ?? "", aqui: true, rumbo: grados(mira), nuevo: o.nuevo === true });
