// Where the «E · …» prompt floats: over the head of the person it names (or the top of the thing), with the AI's «enter the bubble» pill
// between the two when it is the same person. Pure (no DOM, no three.js): screen points and sizes in, positions out, so the rule is
// testable without a browser. interactuar-anclar.ts feeds it every frame while the prompt is on screen.
//
// Rules, in order:
//   1. No known place (a seat, a file hole, behind the camera): `barra` = the prompt keeps its place above the action bar.
//   2. The prompt sits centred on the point, `GAP_PROMPT` above it. The same person has the pill (its head within `MISMA_X`/`MISMA_Y` of the
//      point): pill on the head, the prompt above the pill, `GAP_PILDORA` apart. They move as one block and never overlap.
//   3. A block that falls outside the window or under another piece (`ocupado`) moves to the nearest free gap; when none is free it is
//      kept inside the window where it covers least. It is never placed out of sight.

export type Punto = { x: number; y: number };
export type Talla = { w: number; h: number };
export type Caja = Punto & Talla;

export const GAP_PROMPT = 8, GAP_CABEZA = 4, GAP_PILDORA = 16, MARGEN = 8, AIRE = 8;
/** How far apart (px) the head of the pill's person and the point of the prompt may be to count as the same person. */
export const MISMA_X = 48, MISMA_Y = 64;

export type Entrada = {
  /** Screen point over the head (person) or the top (thing); null = no known place. */
  ancla: Punto | null;
  aviso: Talla;
  /** The AI's pill, when it is shown and its person is on screen: its size and the screen point of that person's head. */
  pildora?: (Talla & { ancla: Punto }) | null;
  ventana: Talla;
  /** What must stay readable: panels, bars, the card. */
  ocupado: readonly Caja[];
};
export type Sitio = { modo: "barra" } | { modo: "cosa" | "arrimado"; aviso: Punto; pildora: Punto | null };

const corta = (a: Caja, b: Caja): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const dentro = (p: Punto, t: Talla, v: Talla): Caja => ({
  x: Math.round(Math.max(MARGEN, Math.min(p.x, v.w - MARGEN - t.w))), y: Math.round(Math.max(MARGEN, Math.min(p.y, v.h - MARGEN - t.h))), w: t.w, h: t.h,
});

/** A block of size `t` whose wanted top-left is `ideal`: the same spot when it is free, else the nearest free one (kept inside the window). */
export function colocar(ideal: Punto, t: Talla, ventana: Talla, ocupado: readonly Caja[]): Punto & { arrimado: boolean } {
  const quiero = dentro(ideal, t, ventana);
  const tapa = (c: Caja): number => ocupado.reduce((s, o) => s + corta(c, o), 0);
  if (tapa(quiero) === 0) return { x: quiero.x, y: quiero.y, arrimado: quiero.x !== Math.round(ideal.x) || quiero.y !== Math.round(ideal.y) };
  // the gaps beside every piece in the way: above, below, left and right of it, kept inside the window
  const candidatas = ocupado.flatMap((o) => [
    dentro({ x: quiero.x, y: o.y - t.h - AIRE }, t, ventana), dentro({ x: quiero.x, y: o.y + o.h + AIRE }, t, ventana),
    dentro({ x: o.x - t.w - AIRE, y: quiero.y }, t, ventana), dentro({ x: o.x + o.w + AIRE, y: quiero.y }, t, ventana),
  ]);
  const lejos = (c: Caja): number => Math.hypot(c.x - quiero.x, c.y - quiero.y);
  const libres = candidatas.filter((c) => tapa(c) === 0).sort((a, b) => lejos(a) - lejos(b));
  if (libres.length) return { x: libres[0]!.x, y: libres[0]!.y, arrimado: true };
  const mejor = [quiero, ...candidatas].reduce((a, b) => (tapa(b) < tapa(a) || (tapa(b) === tapa(a) && lejos(b) < lejos(a)) ? b : a));
  return { x: mejor.x, y: mejor.y, arrimado: true };
}

export function sitioAviso(e: Entrada): Sitio {
  if (!e.ancla) return { modo: "barra" };
  const a = e.ancla, p = e.pildora;
  const misma = !!p && Math.abs(p.ancla.x - a.x) <= MISMA_X && Math.abs(p.ancla.y - a.y) <= MISMA_Y;
  if (p && misma) {
    const bloque: Talla = { w: Math.max(e.aviso.w, p.w), h: e.aviso.h + GAP_PILDORA + p.h };
    const s = colocar({ x: p.ancla.x - bloque.w / 2, y: p.ancla.y - GAP_CABEZA - bloque.h }, bloque, e.ventana, e.ocupado);
    return {
      modo: s.arrimado ? "arrimado" : "cosa",
      aviso: { x: Math.round(s.x + (bloque.w - e.aviso.w) / 2), y: s.y },
      pildora: { x: Math.round(s.x + (bloque.w - p.w) / 2), y: s.y + e.aviso.h + GAP_PILDORA },
    };
  }
  const s = colocar({ x: a.x - e.aviso.w / 2, y: a.y - GAP_PROMPT - e.aviso.h }, e.aviso, e.ventana, e.ocupado);
  const propia = p ? colocar({ x: p.ancla.x - p.w / 2, y: p.ancla.y - GAP_CABEZA - p.h }, p, e.ventana, [...e.ocupado, { x: s.x, y: s.y, ...e.aviso }]) : null;
  return { modo: s.arrimado ? "arrimado" : "cosa", aviso: { x: s.x, y: s.y }, pildora: propia && { x: propia.x, y: propia.y } };
}

/** The pill alone (no prompt on screen): on its person's head, inside the window and clear of the pieces. */
export function sitioPildora(p: Talla & { ancla: Punto }, ventana: Talla, ocupado: readonly Caja[]): Punto {
  const s = colocar({ x: p.ancla.x - p.w / 2, y: p.ancla.y - GAP_CABEZA - p.h }, p, ventana, ocupado);
  return { x: s.x, y: s.y };
}

/** Metres over a person's feet where the prompt hangs (the top of the head). */
export const ALTURA_PERSONA = 1.85;
/** The world point a prompt hangs from: above the head of a person, over the top of a thing (the ring's sphere `m`, see marcaDe); null = no place. */
export const puntoDeAviso = (c: { at?: { x: number; z: number; y?: number }; role?: string }, pies: number, m: { x: number; y: number; z: number; r: number } | null): { x: number; y: number; z: number } | null => {
  if (!c.at) return null;
  if (c.role === "persona") return { x: c.at.x, y: (c.at.y ?? pies) + ALTURA_PERSONA, z: c.at.z };
  return m ? { x: m.x, y: m.y + m.r, z: m.z } : null;
};
