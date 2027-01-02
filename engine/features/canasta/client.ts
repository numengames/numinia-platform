// canasta — client part. Keeps THIS player's wave as the server tells it (which hoop, points, time left, the last shot) and offers the
// verbs to the page (apps/plaza/canasta.ts: the flat-screen HUD and the hoop on your wall in AR) and to agents. It only asks: the server
// decides where every ball lands.
import { tx } from "../../packages/feature/src/idioma.ts";
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg } from "../../packages/feature/src/index.ts";
import { canasta as decl, FUERZA_IDEAL } from "./feature.ts";
import type { Via } from "./feature.ts";
import { encendida, verSi } from "../encendida.ts";
import { cuerpoColocar, cuerpoColocarAqui } from "../colocar.ts";
import type { OpcionesColocar } from "../colocar.ts";

export { FUERZA_IDEAL };
export type { Via };
export type Sitio = { id: string; nombre: string; x: number; y: number; z: number; radio: number; rumbo: number; ocupado: boolean; remoto?: boolean };
/** A ball somebody near you threw: `dx` metres to the hoop's right of its centre, `dy` metres beyond it, as the server decided. */
export type Tiro = { quien: number; sitio: string; numero: number; canasta: boolean; limpia: boolean; puntos: number; oleada: number; dx: number; dy: number };
export type Estado = {
  sitio: string;       // the hoop of my wave ("" = not playing)
  puntos: number;      // the wave's points so far
  tiros: number;       // balls thrown in this wave
  hasta: number;       // when the wave ends (ms, the page's clock)
  ultimo: Tiro | null; // my last ball
  fin: { tiros: number; puntos: number; record: boolean } | null; // how my last wave ended
  aviso: string;       // the last rejection
  marcador: { tiros: number; puntos: number; mejorOleada: number; record: number };
};
export type Que = "estado" | "sitios" | "tiro";
type Res = { ok: true } | { ok: false; why: string };
const SIN: Res = { ok: false, get why() { return tx("the hoop is not on this server", "la canasta no está en este servidor"); } };
const APAGADA: Res = { ok: false, get why() { return tx("the hoop is turned off in this world", "la canasta está apagada en este mundo"); } };
const NINGUNA: Res = { ok: false, get why() { return tx("there is no hoop nearby", "no hay ninguna canasta cerca"); } };
const ahora = () => performance.now();

/** One per page (tests make one per client). `espia` sees every event (tests). */
export function crearCliente(espia?: (event: string, msg: Msg) => void) {
  let A: ClientApi | null = null, puede = false;
  const e: Estado = { sitio: "", puntos: 0, tiros: 0, hasta: 0, ultimo: null, fin: null, aviso: "", marcador: { tiros: 0, puntos: 0, mejorOleada: 0, record: 0 } };
  const oyentes = new Set<(que: Que, tiro?: Tiro) => void>();
  const avisar = (que: Que, tiro?: Tiro) => { for (const fn of oyentes) fn(que, tiro); };
  const apagada = (): boolean => !!A && !encendida(A.estadoDe("funciones").get("canasta"));
  const acotar = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0)) * 1000) / 1000;

  const canasta = {
    estado: (): Readonly<Estado> => e,
    tirando: (): boolean => e.sitio !== "",
    /** The hoops this page knows (none while the piece is off). */
    sitios: (): Sitio[] => (A ? verSi(A.state.keys().map((k) => ({ id: k, ...(A!.state.get(k) as Msg) }) as Sitio), A.estadoDe("funciones").get("canasta")) : []),
    /** While a wave is going no «E» prompt is offered (it would sit on the HUD); the hoop's own only while it is on. */
    ofrece: (feature: string, _key: string): boolean => e.sitio === "" && (feature !== "canasta" || !apagada()),
    /** `desde: "pared"` (AR) or `"lejos"` plays a `remoto` hoop from afar. */
    jugar: (sitio?: string, desde?: "sitio" | "pared" | "lejos"): Res => {
      if (!A) return SIN;
      if (apagada()) return APAGADA;
      const id = sitio ?? canasta.sitios().find((s) => !s.ocupado)?.id;
      return id ? A.send("jugar", { sitio: id, ...(desde ? { desde } : {}) }) : NINGUNA;
    },
    /** Throw: strength 0-1 and the sideways aim (`giro`, -0.5 to 0.5; 0 = the middle). Standing by a free hoop it starts the wave. */
    lanzar: (fuerza: number, giro = 0, via?: Via, sitio?: string): Res => {
      if (!A) return SIN;
      if (apagada()) return APAGADA;
      const id = sitio ?? (e.sitio || canasta.sitios()[0]?.id);
      return id ? A.send("lanzar", { sitio: id, fuerza: acotar(fuerza, 0, 1), giro: acotar(giro, -0.5, 0.5), ...(via ? { via } : {}) }) : NINGUNA;
    },
    salir: (): Res => (A ? (e.sitio ? A.send("salir", {}) : { ok: false, why: tx("you are not playing", "no estás jugando") }) : SIN),
    puedeColocar: (): boolean => !!A && puede && !apagada(),
    colocar: (x: number, z: number, o?: OpcionesColocar): Res => (A ? (apagada() ? APAGADA : A.send("colocar", cuerpoColocar(x, z, o))) : SIN),
    colocarAqui: (mira: number, o?: Omit<OpcionesColocar, "rumbo">): Res => (A ? (apagada() ? APAGADA : A.send("colocar", cuerpoColocarAqui(mira, o))) : SIN),
    alCambiar: (fn: (que: Que, tiro?: Tiro) => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };

  const parte: ClientPart = clientPart(decl, (raw) => {
    const api: ClientApi = espia ? { ...raw, on: (ev, fn) => raw.on(ev, (m) => { espia(ev, m); fn(m); }) } : raw;
    A = api;
    api.on("permiso", (m) => { puede = m.encender === true; avisar("sitios"); });
    api.state.onChange(() => avisar("sitios"));
    api.estadoDe("funciones").onChange((k) => { if (k === "canasta") avisar("sitios"); });
    api.on("oleada", (m) => { e.sitio = String(m.sitio); e.puntos = 0; e.tiros = 0; e.ultimo = null; e.fin = null; e.aviso = ""; e.hasta = ahora() + Number(m.tiempo) * 1000; avisar("estado"); });
    api.on("tiempo", (m) => { e.hasta = ahora() + Number(m.segundos) * 1000; avisar("estado"); });
    api.on("tiro", (m) => {
      const t: Tiro = { quien: Number(m.quien), sitio: String(m.sitio), numero: Number(m.numero), canasta: m.canasta === true, limpia: m.limpia === true, puntos: Number(m.puntos), oleada: Number(m.oleada), dx: Number(m.dx), dy: Number(m.dy) };
      if (t.quien === api.self()) { e.tiros = t.numero; e.puntos = t.oleada; e.ultimo = t; e.aviso = ""; avisar("estado"); }
      avisar("tiro", t);
    });
    api.on("fin", (m) => {
      if (Number(m.quien) !== api.self()) return;
      e.sitio = ""; e.fin = { tiros: Number(m.tiros), puntos: Number(m.puntos), record: m.record === true }; avisar("estado");
    });
    api.on("marcador", (m) => { e.marcador = { tiros: Number(m.tiros), puntos: Number(m.puntos), mejorOleada: Number(m.mejorOleada), record: Number(m.record) }; avisar("estado"); });
    api.on("rechazado", (m) => { e.aviso = String(m.motivo); avisar("estado"); });
  });

  return { parts: [parte], canasta };
}

const pagina = crearCliente();
export const canasta = pagina.canasta;
export default pagina.parts[0];
