// pantalla-medidas: the decisions behind resizing a screen in metres, with no DOM (test/media-33.test.ts). Two kinds of
// screen exist: a video screen of the world (an object; its size is its picture's box times its scale) and a web screen
// standing on its own (ancho × alto). Resizing and changing the source only ask for the server's own verbs
// (objetos `mover`, web `poner`), so the place and the turn are never touched.
import { ANCHO_M, ALTO_M } from "../../features/web/feature.ts";
import { LIMITES, PASO } from "../../features/objetos/feature.ts";
import type { Pantalla, Poner } from "../../features/web/client.ts";
import { PANTALLA_CERCA_M } from "./pantalla-logica.ts";

export type Medidas = { ancho: number; alto: number };
/** What `view.editor.cajaPropia` gives: the thing's own box, unscaled. */
export type Caja = readonly [number, number, number, number, number, number];
export type Destino = { tipo: "monitor"; key: string } | { tipo: "web"; pantalla: Pantalla };

const cm = (v: number) => Math.round(v * 100) / 100;

/** Every existing screen the panel may act on, within reach: video screens first, then web screens standing on their own,
 * each group nearest first. A new screen is not in the list: the panel offers it apart (`NUEVA`). */
export function destinos(yo: { x: number; z: number }, monitores: readonly { key: string; x: number; y: number; z: number }[], web: readonly Pantalla[]): Destino[] {
  const cerca = <T extends { x: number; z: number }>(l: readonly T[]) => l.map((v) => ({ v, d: Math.hypot(v.x - yo.x, v.z - yo.z) })).filter((e) => e.d <= PANTALLA_CERCA_M).sort((a, b) => a.d - b.d).map((e) => e.v);
  return [...cerca(monitores).map((m): Destino => ({ tipo: "monitor", key: m.key })), ...cerca(web.filter((p) => !p.en)).map((pantalla): Destino => ({ tipo: "web", pantalla }))];
}

/** «A new web screen in front of you»: nothing existing is touched. */
export const NUEVA = "new";
export const claveDe = (d: Destino): string => (d.tipo === "monitor" ? `m:${d.key}` : `w:${d.pantalla.id}`);

/** The choice stays on what was chosen. First time (`""`): the nearest video screen, else a new one; a web screen standing on its
 * own is only ever picked by hand. A choice that is gone falls to a new one, never to another existing screen. */
export function elegido(antes: string, hay: readonly Destino[]): string {
  if (!antes) return hay[0]?.tipo === "monitor" ? claveDe(hay[0]) : NUEVA;
  return antes === NUEVA || hay.some((d) => claveDe(d) === antes) ? antes : NUEVA;
}

/** Where a share or a played file goes for the choice in the list: that video screen's key (kept even if it has just gone, so the
 * share is refused instead of moved); with no video screen near, `null` = my own window only; otherwise `undefined` = nowhere
 * until a video screen is chosen (a web screen cannot show it). */
export function destinoDeEnvio(eleccion: string, hayMonitor: boolean): string | null | undefined {
  return eleccion.startsWith("m:") ? eleccion.slice(2) : hayMonitor ? undefined : null;
}

/** The box of a curved screen as if it were flat: `cajaPropia` measures the chord, and the width of a screen is its arc. */
export function cajaSinCurva(caja: Caja, arco: number): Caja {
  const a = (Math.min(180, Math.abs(arco)) * Math.PI) / 180;
  if (!(a > 0)) return caja;
  const k = a / (2 * Math.sin(a / 2)), c = (caja[0] + caja[3]) / 2, m = ((caja[3] - caja[0]) / 2) * k;
  return [c - m, caja[1], caja[2], c + m, caja[4], caja[5]];
}

export function medidasDeMonitor(caja: Caja, escala: { sx: number; sy: number }): Medidas {
  return { ancho: cm((caja[3] - caja[0]) * Math.abs(escala.sx)), alto: cm((caja[4] - caja[1]) * Math.abs(escala.sy)) };
}

/** Keeping the proportion of `antes`: the other side that goes with the one just typed. */
export function conProporcion(antes: Medidas, lado: keyof Medidas, valor: number): Medidas {
  return lado === "ancho" ? { ancho: valor, alto: cm((valor * antes.alto) / antes.ancho) } : { ancho: cm((valor * antes.ancho) / antes.alto), alto: valor };
}

export const medidasValidas = (m: Medidas): boolean => m.ancho >= ANCHO_M.min && m.ancho <= ANCHO_M.max && m.alto >= ALTO_M.min && m.alto <= ALTO_M.max;

/** The scale that gives a video screen these metres (in the wire's steps), or null outside the declared limits. */
export function escalasPara(caja: Caja, m: Medidas): { sx: number; sy: number } | null {
  if (!medidasValidas(m)) return null;
  const escala = (metros: number, lado: number) => cm(Math.round(metros / lado / PASO.escala) * PASO.escala);
  const sx = escala(m.ancho, caja[3] - caja[0]), sy = escala(m.alto, caja[4] - caja[1]);
  const cabe = (s: number) => s >= LIMITES.escala[0] && s <= LIMITES.escala[1];
  return cabe(sx) && cabe(sy) ? { sx, sy } : null;
}

/** The same web screen again with something changed: id, place, turn and size travel with it. The address sent back is the
 * screen's own (`propia`), never the one an operator opened while it is shared. */
export function pedidoWeb(p: Pantalla, cambio: Partial<Poner>): Poner {
  return { id: p.id, url: p.propia, titulo: p.titulo, texto: p.texto, x: p.x, y: p.y, z: p.z, ry: p.ry, ancho: p.ancho, alto: p.alto, en: p.en, ...cambio };
}
