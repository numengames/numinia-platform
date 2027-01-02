// fijar-vr (C8 of the floating screens): what the world's owner sends when they press «Fix these spots for the world» in the VR menu's
// Settings. Pure and tested in Node (test/fijar-vr.test.ts); apps/plaza/xr-menu.ts only reads the page (who may fix, the spot in effect of
// each panel), calls these and shows the text.
//
//   capaParaFijarVR(e)      the layer to send: the world's layer as it is now, with its `vr` replaced by the spots the owner SEES (the
//                           player's, else the world's, of each headset panel); frames, hidden frames and window spots (the 2D part) and
//                           the `vr` entries of ids this page does not know travel on untouched
//   medirCapaVR(capa)       the bytes the layer takes on the wire against MAX_BYTES_CAPA (the same measure as the world piece's client)
//   textoExcesoVR(m, tx)    the message for a layer that does not fit: how many bytes, how many are the headset spots, what to do (never a silent cut)
//   prepararFijadoVR(e)     capaParaFijarVR + the checks: nothing to fix / same as now / too big / ok
import { interfazSinNada, interfazVacia, leerInterfaz } from "../../packages/feature/src/sitios.ts";
import type { InterfazMundo, SitioVR } from "../../packages/feature/src/sitios.ts";
import { IDS_SITIO_VR } from "../../packages/render/src/sitios-vr.ts";

/** What a layer may take on the wire. The same number as MAX_BYTES in features/interfaz-mundo/feature.ts (a test keeps them equal: the page
 *  may not import features/, only main.ts may). */
export const MAX_BYTES_CAPA = 1000;

export type EntradaFijarVR = {
  /** The layer the world has now (its 2D part travels on untouched). */
  mundo: InterfazMundo;
  /** The spot in effect of a headset panel (the player's, else the world's); undefined = the panel's own birth place. */
  sitio: (id: string) => SitioVR | undefined;
  /** The ids of the headset panels this page knows (default: the five of render). */
  ids?: readonly string[];
};

// A fixed spot does not need the millimetre a hand leaves: centimetres and hundredths of a radian keep every entry near 40 bytes.
const cs = (v: number): number => Math.round(v * 100) / 100;
const acota = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const aMundo = (s: SitioVR): SitioVR => ({ dist: acota(cs(s.dist), 0.4, 3), alto: acota(cs(s.alto), 0.3, 2.6), giro: acota(cs(s.giro), -3.14, 3.14) });

export function capaParaFijarVR(e: EntradaFijarVR): InterfazMundo {
  const ids = new Set<string>(e.ids ?? IDS_SITIO_VR);
  const out = interfazVacia();
  for (const [id, v] of Object.entries(e.mundo.marcos)) out.marcos[id] = [v[0], v[1]];
  for (const id of e.mundo.ocultos) out.ocultos.push(id);
  for (const [id, s] of Object.entries(e.mundo.paneles)) out.paneles[id] = { fx: s.fx, fy: s.fy };
  for (const [id, s] of Object.entries(e.mundo.vr)) if (!ids.has(id)) out.vr[id] = { dist: s.dist, alto: s.alto, giro: s.giro };
  for (const id of ids) { const s = e.sitio(id); if (s && Number.isFinite(s.dist + s.alto + s.giro)) out.vr[id] = aMundo(s); } // a spot that is not a number says nothing
  return out;
}

const bytes = (t: string): number => new TextEncoder().encode(t).length;
export type MedidaCapaVR = { bytes: number; limite: number; cabe: boolean; exceso: number; bytesVR: number; entradasVR: number; bytesResto: number };

/** The bytes the layer takes: the JSON the world piece's client puts on the wire (the layer as `leerInterfaz` reads it, keys in its order;
 *  a layer that says nothing is «{}»). */
export function medirCapaVR(capa: InterfazMundo): MedidaCapaVR {
  const r = leerInterfaz(capa);
  const c = r.ok ? r.value : capa;
  const total = interfazSinNada(c) ? bytes("{}") : bytes(JSON.stringify(c));
  const entradasVR = Object.keys(c.vr).length;
  const bytesVR = entradasVR ? bytes(JSON.stringify(c.vr)) : 0;
  return { bytes: total, limite: MAX_BYTES_CAPA, cabe: total <= MAX_BYTES_CAPA, exceso: Math.max(0, total - MAX_BYTES_CAPA), bytesVR, entradasVR, bytesResto: Math.max(0, total - bytesVR) };
}

/** Says how far over the limit the layer is, how much of it is headset spots and what to do. `tx(en, es)` picks the page's language. */
export function textoExcesoVR(m: MedidaCapaVR, tx: (en: string, es: string) => string): string {
  const detalle = tx(`Headset spots: ${m.entradasVR} (${m.bytesVR} B); the rest of the layer (frames, windows): ${m.bytesResto} B.`, `Sitios de gafas: ${m.entradasVR} (${m.bytesVR} B); el resto de la capa (marcos, ventanas): ${m.bytesResto} B.`);
  const consejo = m.bytesResto > m.bytesVR
    ? tx("Most of it is frames and windows: put some back to the engine's spot in Edit interface (on the computer) and fix again.", "Casi todo son marcos y ventanas: devuelve algunos al sitio del motor en Editar interfaz (en el ordenador) y vuelve a fijar.")
    : tx("Put some panels back to their place (double trigger on the handle) and fix again.", "Devuelve algún panel a su sitio (doble gatillo en el asa) y vuelve a fijar.");
  return tx(
    `Not fixed: the world's layer would take ${m.bytes} bytes and the limit is ${m.limite} (${m.exceso} too many). ${detalle} ${consejo}`,
    `No se ha fijado: la capa del mundo ocuparía ${m.bytes} bytes y el límite es ${m.limite} (sobran ${m.exceso}). ${detalle} ${consejo}`,
  );
}

const estable = (vr: Record<string, SitioVR>): string => JSON.stringify(Object.keys(vr).sort().map((id) => [id, vr[id]!.dist, vr[id]!.alto, vr[id]!.giro]));

export type PreparadoFijarVR =
  | { ok: true; capa: InterfazMundo; medida: MedidaCapaVR; paneles: number }
  | { ok: false; motivo: "nada" | "igual" | "grande" | "mal"; medida?: MedidaCapaVR; why?: string };

/** The layer to send, or why not: no panel has a spot (nothing to fix), the world already has exactly these, too big (never cut), or a value the contract refuses. */
export function prepararFijadoVR(e: EntradaFijarVR): PreparadoFijarVR {
  const capa = capaParaFijarVR(e);
  const r = leerInterfaz(capa);
  if (!r.ok) return { ok: false, motivo: "mal", why: r.issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join("; ") };
  if (!Object.keys(r.value.vr).length) return { ok: false, motivo: "nada" };
  const medida = medirCapaVR(r.value);
  if (estable(r.value.vr) === estable(e.mundo.vr)) return { ok: false, motivo: "igual", medida }; // the 2D part always travels as it is: only `vr` can differ
  if (!medida.cabe) return { ok: false, motivo: "grande", medida };
  return { ok: true, capa: r.value, medida, paneles: Object.keys(r.value.vr).length };
}

/** What to say for each outcome (`tx(en, es)` picks the language). `nota` is short: the headset's note shows two lines of 44 characters, so
 *  it never carries the long text; `detalle` (only when there is more to say) goes to the page's notices and the menu's «Notices», whole. */
export type AvisoFijadoVR = { nota: string; detalle?: string };
export function avisoFijadoVR(p: PreparadoFijarVR, tx: (en: string, es: string) => string, envio?: { ok: true } | { ok: false; why: string }): AvisoFijadoVR {
  if (!p.ok) {
    if (p.motivo === "nada") return { nota: tx("Nothing to fix: move a panel by its handle first.", "Nada que fijar: mueve antes algún panel por su asa.") };
    if (p.motivo === "igual") return { nota: tx("The world already has these spots.", "El mundo ya tiene estos sitios.") };
    if (p.motivo === "grande" && p.medida) return { nota: tx(`Not fixed: ${p.medida.bytes} B, the limit is ${p.medida.limite} B`, `No fijado: ${p.medida.bytes} B, el límite es ${p.medida.limite} B`), detalle: textoExcesoVR(p.medida, tx) };
    const why = p.why ?? tx("the spots do not read", "los sitios no se leen");
    return { nota: tx("Not fixed: the spots were refused", "No fijado: los sitios se rechazaron"), detalle: tx(`Not fixed: ${why}`, `No se ha fijado: ${why}`) };
  }
  if (envio && !envio.ok) return { nota: tx("Not fixed: the world refused them", "No fijado: el mundo los rechazó"), detalle: tx(`Not fixed: ${envio.why}`, `No se ha fijado: ${envio.why}`) };
  return { nota: tx(`Spots fixed for the world (${p.paneles} ${p.paneles === 1 ? "panel" : "panels"})`, `Sitios fijados para el mundo (${p.paneles} ${p.paneles === 1 ? "panel" : "paneles"})`) };
}
