// fijar-mundo (A5): what the world's owner sends when they press «Fix for this world» in Edit interface. Pure and tested in Node;
// apps/plaza/edicion.ts only reads the page (the composed frames, the windows' spots), calls these and shows the text.
//
//   capaParaFijar(entrada)   the layer to send: what the owner SEES (frame offsets and hidden frames composed from the three layers,
//                            the spot in effect of each window) on top of what this page cannot see (entries of unknown ids, the headset spots)
//   medirCapa(capa)          the bytes the layer takes on the wire (the same JSON the world piece sends) against MAX_BYTES_CAPA
//   prepararFijado(entrada)  capaParaFijar + the checks: nothing to fix / too big (says what to trim) / ok
//   textoExceso(medida, tx)  the message for a layer that does not fit: how much, which part is the biggest, what to do (never a silent cut)
//   queHaCambiado(antes, despues)  none | new | changed | removed, for the notice when a layer arrives
import { interfazSinNada, interfazVacia, leerInterfaz } from "../../packages/feature/src/sitios.ts";
import type { InterfazMundo, SitioPanel } from "../../packages/feature/src/sitios.ts";
import type { Disposicion } from "../../packages/client/src/disposicion.ts";

/** What a layer may take on the wire. The same number as MAX_BYTES in features/interfaz-mundo/feature.ts (a test keeps them equal: the page
 *  may not import features/, only main.ts may). */
export const MAX_BYTES_CAPA = 1000;

export type EntradaFijar = {
  /** The frames as the owner sees them (player > world > engine): offsets and hidden ids. */
  compuesto: Disposicion;
  /** The ids of the frames and windows this page can see (what is not here is kept as the world has it). */
  idsMarcos: readonly string[];
  idsVentanas: readonly string[];
  /** The spot in effect of each window (the player's, else the world's), null = the engine's own. */
  ventanas: Readonly<Record<string, SitioPanel | null>>;
  /** The layer the world has now (its headset spots and unknown ids travel on). */
  mundo: InterfazMundo;
};

export function capaParaFijar(e: EntradaFijar): InterfazMundo {
  const out = interfazVacia();
  const marcos = new Set(e.idsMarcos), ventanas = new Set(e.idsVentanas);
  for (const [id, v] of Object.entries(e.mundo.marcos)) if (!marcos.has(id)) out.marcos[id] = [v[0], v[1]];
  for (const id of e.idsMarcos) { const v = e.compuesto.mov[id]; if (v && (v[0] !== 0 || v[1] !== 0)) out.marcos[id] = [v[0], v[1]]; }
  for (const id of e.mundo.ocultos) if (!marcos.has(id)) out.ocultos.push(id);
  for (const id of e.idsMarcos) if (e.compuesto.oculto.includes(id) && !out.ocultos.includes(id)) out.ocultos.push(id);
  for (const [id, s] of Object.entries(e.mundo.paneles)) if (!ventanas.has(id)) out.paneles[id] = { fx: s.fx, fy: s.fy };
  for (const id of e.idsVentanas) { const s = e.ventanas[id]; if (s) out.paneles[id] = { fx: s.fx, fy: s.fy }; }
  for (const [id, s] of Object.entries(e.mundo.vr)) out.vr[id] = { dist: s.dist, alto: s.alto, giro: s.giro };
  return out;
}

const bytes = (t: string): number => new TextEncoder().encode(t).length;
export type PartesCapa = "marcos" | "ocultos" | "paneles" | "vr";
export type MedidaCapa = { bytes: number; limite: number; cabe: boolean; exceso: number; partes: Record<PartesCapa, { entradas: number; bytes: number }> };

/** The bytes the layer takes: the JSON the world piece puts on the wire (the layer as `leerInterfaz` reads it, keys in its order). */
export function medirCapa(capa: InterfazMundo): MedidaCapa {
  const r = leerInterfaz(capa);
  const c = r.ok ? r.value : capa;
  const total = interfazSinNada(c) ? bytes("{}") : bytes(JSON.stringify(c));
  const parte = (k: PartesCapa): { entradas: number; bytes: number } => { const v = c[k]; const n = Array.isArray(v) ? v.length : Object.keys(v).length; return { entradas: n, bytes: n ? bytes(JSON.stringify(v)) : 0 }; };
  return { bytes: total, limite: MAX_BYTES_CAPA, cabe: total <= MAX_BYTES_CAPA, exceso: Math.max(0, total - MAX_BYTES_CAPA), partes: { marcos: parte("marcos"), ocultos: parte("ocultos"), paneles: parte("paneles"), vr: parte("vr") } };
}

const NOMBRE_PARTE: Record<PartesCapa, { en: string; es: string }> = {
  marcos: { en: "moved frames", es: "marcos movidos" }, // i18n-ok: both languages kept as data; shown through tx()
  ocultos: { en: "hidden frames", es: "marcos ocultos" }, // i18n-ok: both languages kept as data; shown through tx()
  paneles: { en: "window spots", es: "sitios de ventanas" }, // i18n-ok: both languages kept as data; shown through tx()
  vr: { en: "headset spots", es: "sitios de gafas" }, // i18n-ok: both languages kept as data; shown through tx()
};

/** Says how far over the limit the layer is, which part weighs most and what to do. `tx(en, es)` picks the page's language. */
export function textoExceso(m: MedidaCapa, tx: (en: string, es: string) => string): string {
  const orden = (Object.keys(m.partes) as PartesCapa[]).filter((k) => m.partes[k].entradas).sort((a, b) => m.partes[b].bytes - m.partes[a].bytes);
  const gordo = orden[0];
  const dice = (k: PartesCapa): string => `${tx(NOMBRE_PARTE[k].en, NOMBRE_PARTE[k].es)}: ${m.partes[k].entradas} (${m.partes[k].bytes} B)`;
  const detalle = orden.map(dice).join(" · ");
  const consejo = gordo === "vr"
    ? tx("Most of it is headset spots: those are trimmed from the headset's menu.", "Casi todo son sitios de gafas: se recortan desde el menú de las gafas.")
    : tx("Put some frames or windows back to the engine's spot (Back, or hide fewer frames) and fix again.", "Devuelve algunos marcos o ventanas al sitio del motor (Volver, u oculta menos marcos) y vuelve a fijar.");
  return tx(
    `Not fixed: the world's layer would take ${m.bytes} bytes and the limit is ${m.limite} (${m.exceso} too many). ${detalle}. ${consejo}`,
    `No se ha fijado: la capa del mundo ocuparía ${m.bytes} bytes y el límite es ${m.limite} (sobran ${m.exceso}). ${detalle}. ${consejo}`,
  );
}

export type PreparadoFijar = { ok: true; capa: InterfazMundo; medida: MedidaCapa } | { ok: false; motivo: "nada" | "grande" | "mal"; medida?: MedidaCapa; why?: string };

/** The layer to send, or why not: nothing to fix (the owner sees only the engine's spots), too big (never cut), or a value the contract refuses. */
export function prepararFijado(e: EntradaFijar): PreparadoFijar {
  const capa = capaParaFijar(e);
  const r = leerInterfaz(capa);
  if (!r.ok) return { ok: false, motivo: "mal", why: r.issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join("; ") };
  if (interfazSinNada(r.value)) return { ok: false, motivo: "nada" };
  const medida = medirCapa(r.value);
  if (!medida.cabe) return { ok: false, motivo: "grande", medida };
  return { ok: true, capa: r.value, medida };
}

export type Cambio = "igual" | "nueva" | "cambiada" | "quitada";
/** What a layer arriving means to whoever has the old one: nothing, the world now fixes spots, they changed, or they were all removed. */
export function queHaCambiado(antes: InterfazMundo, despues: InterfazMundo): Cambio {
  if (JSON.stringify(antes) === JSON.stringify(despues)) return "igual";
  if (interfazSinNada(despues)) return "quitada";
  return interfazSinNada(antes) ? "nueva" : "cambiada";
}
