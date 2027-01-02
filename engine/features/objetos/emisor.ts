// objetos — where a sound comes from: its own sphere, an invisible point, a new house speaker, or any thing of the world.
// A sound that comes out of a thing keeps that thing's id and its own place ON it (`emisorX/Y/Z`, metres in the thing's own axes, before its
// scale); its x, y, z are always worked out here from both, so pages, agents and a restart read one true place. Linking needs permission over the
// sound AND the thing, and so does carrying it: when somebody moves the thing, a sound they could not move by hand (somebody else's for an AI, or a
// pinned one) stays where it is and only its point on the thing is worked out again. The thing is never held back by what hangs from it.
import { transformarPuntos } from "../../packages/feature/src/index.ts";
import type { Msg } from "../../packages/feature/src/index.ts";
import { ALTAVOZ, EMISOR_TOPE, LIMITES, PASO, SIN_EMISOR } from "./feature.ts";
import { q } from "./geometria.ts";
import type { Obra } from "./obra.ts";

/** A sound let go with its thing: what it was, to link it again if the thing comes back (undo). */
export type Suelto = { id: string; antes: Msg };
export type Emisores = ReturnType<typeof crearEmisores>;
type Punto = readonly [number, number, number];

const SITIO = ["x", "y", "z"] as const;
export const mismoSitio = (a: Msg, b: Msg): boolean => SITIO.every((k) => Number(a[k]) === Number(b[k]));
/** The id of the thing a sound comes out of; "" = none. */
export const emisorDe = (o: Msg | undefined): string => (o?.tipo === "sonido" ? String(o.emisorObjeto ?? "") : "");

/** A point on a thing (its own axes, before its scale) → the world. */
function enMundo(p: Punto, cosa: Msg): Pick<Msg, "x" | "y" | "z"> {
  const r = transformarPuntos(new Float64Array(p), cosa);
  const en = (v: number, [min, max]: readonly [number, number]) => q(Math.max(min, Math.min(max, v)), PASO.pos);
  return { x: en(r[0]!, LIMITES.x), y: en(r[1]!, LIMITES.y), z: en(r[2]!, LIMITES.z) };
}
/** The way back: a place of the world → the point on the thing, however far. */
function enCosa(o: Msg, cosa: Msg): Punto {
  const ejes = transformarPuntos(new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), { ...cosa, x: 0, y: 0, z: 0, sx: 1, sy: 1, sz: 1 });
  const d = SITIO.map((k) => Number(o[k]) - Number(cosa[k]));
  const eje = (s: string, i: number) => Number(((d[0]! * ejes[i * 3]! + d[1]! * ejes[i * 3 + 1]! + d[2]! * ejes[i * 3 + 2]!) / Number(cosa[s])).toFixed(3)) + 0;
  return [eje("sx", 0), eje("sy", 1), eje("sz", 2)];
}
const puntoDe = (o: Msg): Punto => [Number(o.emisorX), Number(o.emisorY), Number(o.emisorZ)];
const conPunto = ([emisorX, emisorY, emisorZ]: Punto) => ({ emisorX, emisorY, emisorZ });
const mismoPunto = (a: Punto, b: Punto): boolean => a.every((v, i) => v === b[i]);
const cabe = (p: Punto): boolean => p.every((v) => Math.abs(v) <= EMISOR_TOPE);

export function crearEmisores({ api, guardar, suyo }: Pick<Obra, "api" | "suyo"> & { guardar: (id: string, o: Msg) => void }) {
  const atados = new Map<string, string>(); // sound → the thing it comes out of: moving a thing with no sounds costs nothing
  const sonidosDe = (cosa: string): string[] => [...atados].filter(([s, c]) => c === cosa && emisorDe(api.state.get(s)) === cosa).map(([s]) => s);
  /** The rule of the verb `mover`, for a sound carried by its thing: it is not pinned and `from` may change it (no `from` = the world itself). */
  const llevable = (from: number | undefined, id: string): boolean => api.state.get(id)?.fijado !== true && (from === undefined || suyo(from, id));
  /** Put a sound at its point on its thing. */
  const llevar = (id: string): void => {
    const o = api.state.get(id), cosa = api.state.get(emisorDe(o));
    if (!o || !cosa) return;
    const sitio = enMundo(puntoDe(o), cosa);
    if (!mismoSitio(o, sitio)) guardar(id, { ...o, ...sitio });
  };
  /** The same, unless it is there already as finely as a point can say (on a big thing a point is coarser than a place). */
  const ajustar = (id: string): void => {
    const o = api.state.get(id), cosa = api.state.get(emisorDe(o));
    if (o && cosa && !mismoPunto(enCosa(o, cosa), puntoDe(o))) llevar(id);
  };
  const soltar = (id: string): void => {
    const o = api.state.get(id);
    atados.delete(id);
    if (o && emisorDe(o)) api.state.set(id, { ...o, ...SIN_EMISOR });
  };
  /** The thing moved and the sound does not: same place to the centimetre, another point on the thing (too far for one = loose, as when the thing goes). */
  const sujetar = (id: string): void => {
    const o = api.state.get(id), cosa = api.state.get(emisorDe(o));
    if (!o || !cosa) return;
    const p = enCosa(o, cosa);
    if (!cabe(p)) soltar(id);
    else if (!mismoPunto(p, puntoDe(o))) api.state.set(id, { ...o, ...conPunto(p) });
  };
  /** A linked sound somebody put in another place: that place, kept as a point on its thing. Anything else comes back as it is. */
  const anclar = (o: Msg): Msg => {
    const cosa = api.state.get(emisorDe(o));
    if (!cosa) return o;
    const p = enCosa(o, cosa);
    if (cabe(p)) return { ...o, ...conPunto(p) };
    const tope = p.map((v) => Math.max(-EMISOR_TOPE, Math.min(EMISOR_TOPE, v))) as unknown as Punto;
    return { ...o, ...conPunto(tope), ...enMundo(tope, cosa) };
  };
  /** After ANY change `from` made to thing `id` (placed, moved, turned, scaled, restored or gone); no `from` = the world itself. `quietos` =
   * sounds this same action already put where they go: they stay there, instead of being carried a second time. */
  const tras = (id: string, from?: number, quietos?: ReadonlySet<string>): void => {
    const o = api.state.get(id), cosa = emisorDe(o);
    if (cosa) {
      const c = api.state.get(cosa);
      if (!c || c.tipo === "sonido") soltar(id);
      else { atados.set(id, cosa); if (quietos?.has(id) || (from === undefined && !llevable(from, id))) sujetar(id); else ajustar(id); }
    } else atados.delete(id);
    if (atados.size === 0) return;
    for (const s of sonidosDe(id)) {
      if (!o) soltar(s);
      else if (quietos?.has(s) || !llevable(from, s)) sujetar(s);
      else llevar(s);
    }
  };
  for (const k of api.state.keys()) if (emisorDe(api.state.get(k))) tras(k); // a saved link to a thing that is not there is no link
  return {
    tras, anclar,
    atado: (id: string): boolean => atados.has(id),
    /** All of them again: the ground moved the things, pinned ones too (asentar.ts asks first whether that touches somebody else's). */
    todos: (): void => { for (const s of [...atados.keys()]) ajustar(s); },
    olvidar: (): void => atados.clear(),
    /** The sounds a thing is about to let go. */
    sueltos: (cosa: string): Suelto[] => sonidosDe(cosa).map((id) => ({ id, antes: api.state.get(id)! })),
    /** The thing came back (undo): the sounds it let go come out of it again, unless somebody moved, linked or deleted them meanwhile. */
    reatar(cosa: string, lista: readonly Suelto[], from: number): void {
      for (const { id, antes } of lista) {
        const o = api.state.get(id);
        if (!o || o.tipo !== "sonido" || emisorDe(o) || !mismoSitio(o, antes) || !suyo(from, id)) continue;
        api.state.set(id, { ...o, emisorObjeto: cosa, emisorX: antes.emisorX, emisorY: antes.emisorY, emisorZ: antes.emisorZ });
        atados.set(id, cosa);
        sujetar(id);
      }
    },
  };
}

/** The verb `emisor`. `ponerAltavoz` plants the house speaker as `colocar` would (room, quota, signature) and gives its id, or "" (already refused). */
export function escucharEmisor({ api, tx, rechazar, puede, objeto, apuntar, hecho, emisores, ponerAltavoz }: Obra & { emisores: Emisores; ponerAltavoz: (from: number, sitio: Msg, lote: string) => string }): void {
  api.on("emisor", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.tipo !== "sonido") return void rechazar(from, tx("emisor_solo_sonido", { nombre: String(o.nombre || id) }));
    const listo = () => hecho(from, id, "ajustar", { oculto: api.state.get(id)?.oculto === true });
    const poner = (n: Msg, lote = "") => { apuntar(from, { id, antes: o }, { lote }); api.state.set(id, n); emisores.tras(id, from); listo(); };
    if (m.emisor === "altavoz") {
      if (api.state.get(emisorDe(o))?.modelo === ALTAVOZ) return void listo(); // sent twice: one speaker
      const lote = `e${id}.${api.tick()}`.slice(0, 16), altavoz = ponerAltavoz(from, o, lote);
      if (altavoz) poner({ ...o, ...SIN_EMISOR, emisorObjeto: altavoz, oculto: true }, lote);
      return;
    }
    if (m.emisor === "objeto") {
      const cosa = objeto(from, m.objeto), de = String(m.objeto);
      if (!cosa) return;
      if (cosa.tipo === "sonido") return void rechazar(from, tx("emisor_sonido"));
      if (emisorDe(o) === de) return void listo(); // it keeps its point on the thing
      if (o.fijado && !mismoSitio(o, cosa)) return void rechazar(from, tx("fijado_mover"));
      return poner({ ...o, ...SIN_EMISOR, emisorObjeto: de, oculto: true });
    }
    poner({ ...o, ...SIN_EMISOR, oculto: m.emisor === "invisible" });
  });
}
