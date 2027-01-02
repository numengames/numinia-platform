// cogibles — client part (v1, J4). On the floor: `view.place` at its spot. In someone's hand: `view.lleva` on that
// person (the same hook that wears a good, features/bienes) and nothing on the floor. The action «Soltar» (Q on a
// keyboard, a button on a touch screen) asks the server; nothing is decided here. TIR1: «Lanzar» throws it instead: the page only says how
// hard (0-100) and where it aims (`apuntar`, set by apps/plaza/lanzar.ts: the camera, or a hand's velocity in VR); the server clamps and flies it.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg, MovimientoVista, PlacedObject } from "../../packages/feature/src/index.ts";
import { cogibles as decl, NADIE } from "./feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** The house block (features/objetos/biblioteca.json «bloque», CC0) when a thing has no model of its own. */
/** COG2: how long the column of light over a spot you dropped (or a throw that landed) stays. */
export const MARCA_MS = 4000;
export const MODELO_CAJA = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588";
export type Rumbo = { x: number; y: number; z: number };
export type Cosa = { id: string; nombre: string; x: number; y: number; z: number; modelo: string; escala: number; radio: number; portador: number; manos?: number; mano?: number };
/** COG1: the view slot of a hand: the right one is the default slot of what a person wears in the hand, the left one has its own. */
export const ranuraDeMano = (mano: unknown): "izquierda" | undefined => (Number(mano) === 1 ? "izquierda" : undefined);
type Res = { ok: true } | { ok: false; why: string };
const sin = (): Res => ({ ok: false, why: tx("the cogibles feature is not on this server", "la función cogibles no está en este servidor") });

/** How it lies on the floor. Pure. */
export const enElSuelo = (v: Pick<Cosa, "x" | "y" | "z" | "modelo" | "escala">): PlacedObject =>
  ({ model: v.modelo || MODELO_CAJA, x: v.x, y: v.y + v.escala / 2, z: v.z, rx: 0, ry: 0, rz: 0, sx: v.escala, sy: v.escala, sz: v.escala, animate: false });

/** ANI1: what the page plays on whoever the server says has picked something up: the house «coger» clip, once (never a hold; walking away ends it). */
export const MOV_COGER: MovimientoVista = { id: "coger", clips: ["coger"], modo: "una", hastaS: 5, viva: true };

export function crearCliente() {
  let A: ClientApi | null = null;
  const oyentes = new Set<(id: string) => void>();
  const enMano = new Map<string, { quien: number; ranura: "izquierda" | undefined }>(); // thing → who and which hand the page last drew it on
  const manoOcupada = new Map<string, string>(); // `quien/hand` → the thing drawn there (a swap may deliver the new thing before the old one leaves: the old one must not erase it)
  const cogibles = {
    lista: (): Cosa[] => (A ? A.state.keys().map((k) => ({ id: k, ...(A!.state.get(k) as Msg) }) as Cosa) : []),
    /** What this page's player carries now (ids). */
    mias: (): string[] => (A ? cogibles.lista().filter((c) => Number(c.portador) === A!.self()).map((c) => c.id) : []),
    coger: (id: string): Res => (A ? A.send("coger", { cosa: id }) : sin()),
    soltar: (id = ""): Res => (A ? A.send("soltar", { cosa: id }) : sin()),
    /** TIR1: throw what you carry: `fuerza` 0-100, `rumbo` any vector (the server normalises and clamps both). */
    lanzar: (fuerza: number, rumbo: Rumbo, id = ""): Res => {
      if (!A) return sin();
      const l = Math.hypot(rumbo.x, rumbo.y, rumbo.z), k = Number.isFinite(l) && l > 0 ? 1 / l : 0; // the schema holds unit components (-1..1): a hand's velocity is scaled down first
      return A.send("lanzar", { cosa: id, fuerza: Math.round(Math.max(0, Math.min(100, Number.isFinite(fuerza) ? fuerza : 0))), dx: rumbo.x * k, dy: rumbo.y * k, dz: rumbo.z * k });
    },
    /** TIR1: where the page aims right now (the camera); set by the page once it loads the throw's code. null = nothing to aim with. */
    apuntar: null as (() => Rumbo) | null,
    /** TIR1: the button's throw (no charging): medium force where the page aims. */
    lanzarYa: (fuerza = 60): Res => { const r = cogibles.apuntar?.(); return r ? cogibles.lanzar(fuerza, r) : { ok: false, why: tx("nothing to aim with here", "no hay con qué apuntar aquí") }; },
    alCambiar: (fn: (id: string) => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange((key, v) => {
      const antes = enMano.get(key);
      const portador = v ? Number(v.portador) : NADIE, ranura = ranuraDeMano(v?.mano);
      if (antes && (antes.quien !== portador || antes.ranura !== ranura)) {
        const sitio = `${antes.quien}/${antes.ranura ?? "derecha"}`;
        if (manoOcupada.get(sitio) === key) { manoOcupada.delete(sitio); api.view.lleva?.(antes.quien, null, antes.ranura); }
        enMano.delete(key);
      }
      if (v && portador !== NADIE) { manoOcupada.set(`${portador}/${ranura ?? "derecha"}`, key); api.view.lleva?.(portador, { model: String(v.modelo) || MODELO_CAJA, donde: "mano", nombre: String(v.nombre) }, ranura); enMano.set(key, { quien: portador, ranura }); }
      api.view.place?.(`cogibles:${key}`, v && portador === NADIE ? enElSuelo(v as unknown as Cosa) : null);
      api.view.tag?.(`cogibles:${key}`, v && portador === NADIE ? { text: String(v.nombre), x: Number(v.x), y: Number(v.y) + Number(v.escala) + 0.3, z: Number(v.z) } : null);
      for (const fn of oyentes) fn(key);
    });
    // COG2: where YOUR thing comes to rest. Dropping it, or the throw landing, raises a short column of light with its name over the spot (a ball on the floor is easy to lose from a headset).
    const marcarSuelta = new Set<string>(), marcarLanzada = new Set<string>();
    const marcar = (id: string) => { const v = A?.state.get(id) as Msg | undefined; if (v && Number(v.portador) === NADIE) api.view.beacon?.(Number(v.x), Number(v.z), String(v.nombre), MARCA_MS); };
    api.state.onChange((key, v) => { if (v && marcarSuelta.delete(key) && Number(v.portador) === NADIE) marcar(key); });
    api.on("cambio", (m) => { if (Number(m.quien) !== api.self()) return; const id = String(m.cosa); if (m.que === "soltada") { const v = A?.state.get(id) as Msg | undefined; if (v && Number(v.portador) === NADIE) marcar(id); else marcarSuelta.add(id); } else if (m.que === "lanzada") marcarLanzada.add(id); else { marcarSuelta.delete(id); marcarLanzada.delete(id); } });
    api.on("aterriza", (m) => { const id = String(m.cosa); if (marcarLanzada.delete(id)) marcar(id); });
    // ANI1: a confirmed pick-up (the server says so, near everybody who sees them) plays the «coger» clip; where no avatar can play it (a capsule) the hop stays
    api.on("cambio", (m) => { const quien = Number(m.quien); if (m.que === "cogida" && api.view.movimiento?.(quien, MOV_COGER)) return; api.view.bounce(quien, 300); });
    api.action({ id: "soltar", get label() { return tx("Drop", "Soltar"); }, key: "KeyQ", get description() { return tx("Drop what you hold in your hand", "Sueltas lo que llevas en la mano"); }, get describe() { return tx("Drop what you hold in your hand", "Soltar lo que llevas en la mano"); }, run: () => { if (cogibles.mias().length) cogibles.soltar(); } });
    api.action({ id: "lanzar", get label() { return tx("Throw", "Tirar"); }, get description() { return tx("Throw what you hold, where you look", "Tiras lo que llevas hacia donde miras"); }, get describe() { return tx("Throw what you hold in your hand where you look (hold the throw key to charge, release to throw)", "Tirar lo que llevas en la mano hacia donde miras (mantén la tecla de tirar para cargar, suelta para tirar)"); }, disponible: () => cogibles.mias().length > 0, run: () => { if (cogibles.mias().length) cogibles.lanzarYa(); } });
  });
  return { parts: [parte], cogibles };
}

const pagina = crearCliente();
export const cogibles = pagina.cogibles;
export default pagina.parts[0];
