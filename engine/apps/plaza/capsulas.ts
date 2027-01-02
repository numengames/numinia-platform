// capsulas — the page's box (CAP1). A lazy chunk: the door (capsulas-puerta.ts) fetches it only once the world says the capsules are on, so a world
// with the piece off never loads a byte of it. The SERVER decides everything (features/capsulas): the page keeps a small panel with the kinds of
// capsule the box offers, throws on a press (the server picks the spot 5 m ahead of the person and says no, with the reason, when it cannot) and
// draws what the server says happened: the capsule's arc across the screen and a white puff where it landed (and the puff folding in when it is
// picked up). It decides nothing and costs nothing while idle: no timer, no frame loop; the two or three pills and puffs it ever needs are built
// the first time and reused (Web Animations, run by the compositor). Reduced motion («Reduce motion» setting or the system's): no arc, only a
// short fade where it landed; text and sound (the engine's announcements) stay. In a headset the HTML is not drawn: the announcements are.
// There is NO standalone entry any more (2026-12-15): the capsules are thrown and picked up from the Bag's «Capsules» tab (capsulas-bolsa.ts) and from
// action-bar slots (features/capsulas/client.ts, put there from that tab); both go through `capsulasPagina` below. `#capsulas-panel` stays as an
// invisible, aria-hidden host of the counters (`data-vuelos`, `data-bocanadas`) and the status line that tests read. Picking one up in the world («recoger»
// on its card) and the throw's physics are untouched: the server decides, this only draws.
// What a test or an agent reads: `estado()`, the panel's `data-` counters, and the shared state of `capsulas` (one card per unfolded capsule).
import { crearCaja } from "../../features/capsulas/caja.ts";
import type { Lanzada, Plegada, Rt } from "../../features/capsulas/caja.ts";
import { arco, miraDeYaw } from "../../features/capsulas/arco.ts";
import type { Punto } from "../../features/capsulas/arco.ts";
import { capsulasPagina } from "../../features/capsulas/pagina.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";

/** What the box needs of the 3D view (the page's `view`): where the camera looks, and where a point of the world falls on the screen (CSS px). */
export type Vista = { cam?: { yaw?: () => number }; puntoEnPantalla?: (x: number, y: number, z: number) => Punto | null; /** LAN2: draws a thing flying its arc in the world (the view's `lanzado`); without it another person's capsule only puffs where it lands */ lanzado?: (e: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; ms?: number; retrasoMs?: number; color?: number; quien?: number }) => void };
/** `gesto` plays a move on this person's body (the wind-up of a throw: the page's `gestos.hacer`); without it the capsule only flies. */
export type Contexto = { rt: Rt; view: Vista; gesto?: (id: string) => unknown };

/** CAP2: the capsule is held at the hip for CARGA_MS (the throwing move's wind-up) and then flies; the throw is the move `GESTO_LANZAR`. */
export const VUELO_MS = 650, BOCANADA_MS = 500, PLIEGUE_MS = 300, FADE_MS = 200, NO_MS = 1400, POOL = 3, ESPALDA_M = 0.3, ALTURA_CADERA_M = 1, CARGA_MS = 370, MANO_M = 1.5, MANO_ADELANTE_M = 0.3, GESTO_LANZAR = "lanzar";
const COLORES: Readonly<Record<string, string>> = { estanque: "var(--n-raro)", diana: "var(--n-grana)", canasta: "var(--n-legendario)" };
const COLORES3D: Readonly<Record<string, number>> = { estanque: 0x018ea1, diana: 0xe8654a, canasta: 0xd9641e };
const NOMBRES: Readonly<Record<string, () => string>> = { estanque: () => tx("Fishing pond", "Estanque de pesca"), diana: () => tx("Dartboard", "Diana de dardos"), canasta: () => tx("Basketball hoop", "Canasta") };
const nombre = (tipo: string): string => NOMBRES[tipo]?.() ?? tipo;
const reducido = (): boolean => document.documentElement.classList.contains("menos-movimiento") || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);

const ESTILO = `#capsulas-panel,.capsulas-vuelo[hidden],.capsulas-puf[hidden]{display:none}
.capsulas-vuelo,.capsulas-puf{position:fixed;left:0;top:0;z-index:40;pointer-events:none;will-change:transform}
.capsulas-vuelo{width:14px;height:22px;margin:-11px 0 0 -7px;border-radius:7px;border:2px solid var(--n-sup)}
.capsulas-puf{width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;background:var(--n-sup)}`;

type Res = { ok: true } | { ok: false; why: string };
type Hoja = { el: HTMLElement; libre: boolean };

export function montarCapsulas(c: Contexto) {
  const { rt, view } = c, caja = crearCaja(rt);
  const estilo = el("style", { textContent: ESTILO });
  const estado = el("p", { className: "estado" }); estado.setAttribute("aria-hidden", "true"); // the engine's announcements already say it aloud
  const panel = el("section", { id: "capsulas-panel", hidden: true }, estado);
  panel.setAttribute("aria-hidden", "true"); panel.dataset.vuelos = "0"; panel.dataset.bocanadas = "0";
  document.head.appendChild(estilo); document.body.appendChild(panel);
  const vuelos: Hoja[] = [], bocanadas: Hoja[] = [];
  let texto = "", noReloj = 0, vivo = true;
  const relojes = new Set<number>(); // the puffs waiting for a 3D flight to land (LAN2); an event each, nothing between

  const decir = (t: string): void => { texto = t; estado.textContent = t; };
  const lanzar = (tipo: string): Res => {
    const yaw = view.cam?.yaw?.(), r = caja.lanzar(tipo, typeof yaw === "number" ? miraDeYaw(yaw) : 0);
    if (!r.ok) decir(r.why); // the page's own refusal (no connection yet…); the server's «no» arrives as an event
    else if (c.gesto && !reducido()) { try { c.gesto(GESTO_LANZAR); } catch { /* the move is only the picture of the throw */ } } // the body winds up; whoever is near sees it through the server's notice of the move
    return r;
  };

  // ---- the picture: pooled, drawn only when the server says a capsule flew or folded; nothing runs between events ----
  const coger = (pool: Hoja[], clase: string): Hoja | null => {
    let h = pool.find((x) => x.libre);
    if (!h && pool.length < POOL) { const e = el("div", { className: clase, hidden: true }); e.setAttribute("aria-hidden", "true"); document.body.appendChild(e); h = { el: e, libre: true }; pool.push(h); }
    if (!h) return null;
    h.libre = false; h.el.hidden = false; return h;
  };
  const devolver = (h: Hoja): void => { h.el.hidden = true; h.libre = true; };
  const contar = (campo: "vuelos" | "bocanadas"): void => { panel.dataset[campo] = String(Number(panel.dataset[campo]) + 1); };
  const mover = (p: Punto, extra = ""): string => `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)${extra}`;
  /** A white puff where something unfolded (`sale`) or folded (`entra`); under reduced motion, only a short fade. */
  function bocanada(p: Punto, modo: "sale" | "entra"): void {
    const h = coger(bocanadas, "capsulas-puf");
    if (!h || typeof h.el.animate !== "function") { if (h) devolver(h); return; }
    contar("bocanadas");
    const quieto = reducido(), sale = modo === "sale";
    const kf: Keyframe[] = quieto ? [{ opacity: 0.9, transform: mover(p) }, { opacity: 0, transform: mover(p) }]
      : sale ? [{ opacity: 1, transform: mover(p, " scale(.2)") }, { opacity: 0, transform: mover(p, " scale(1.8)") }]
      : [{ opacity: 0.9, transform: mover(p, " scale(1.4)") }, { opacity: 0, transform: mover(p, " scale(.2)") }];
    const a = h.el.animate(kf, { duration: quieto ? FADE_MS : sale ? BOCANADA_MS : PLIEGUE_MS, easing: sale ? "ease-out" : "ease-in" });
    a.onfinish = a.oncancel = () => devolver(h);
  }
  /** The capsule across the screen from `desde` to `hasta`, then `fin`. Reduced motion has no arc: the caller goes straight to `fin`. */
  function volar(tipo: string, desde: Punto, hasta: Punto, fin: () => void, espera = 0): void {
    const h = reducido() ? null : coger(vuelos, "capsulas-vuelo");
    if (!h || typeof h.el.animate !== "function") { if (h) devolver(h); fin(); return; }
    contar("vuelos");
    h.el.style.background = COLORES[tipo] ?? "var(--n-texto3)";
    const pts = arco(desde, hasta, 6);
    const a = h.el.animate(pts.map((p, i) => ({ transform: mover(p, ` rotate(${Math.round((i / (pts.length - 1)) * 540)}deg)`) })), { duration: VUELO_MS, delay: espera, fill: "backwards", easing: "linear" }); // `espera`: held at the hip during the wind-up
    a.onfinish = () => { devolver(h); fin(); };
    a.oncancel = () => devolver(h);
  }
  
  /** Where the capsule leaves from: the thrower's back (a hand's width behind the hip, away from the way they threw), on the screen. */
  const espalda = (l: Lanzada): Punto | null => {
    const dx = l.x - l.ox, dz = l.z - l.oz, d = Math.hypot(dx, dz) || 1;
    return view.puntoEnPantalla?.(l.ox - (dx / d) * ESPALDA_M, l.y + ALTURA_CADERA_M, l.oz - (dz / d) * ESPALDA_M) ?? null;
  };
  /** LAN2: what others near see: the capsule leaves the thrower's hand at the clip's release frame and flies the server's arc in the world (a pooled mesh in the view); the puff comes when it lands. */
  function volar3d(l: Lanzada): void {
    const dx = l.x - l.ox, dz = l.z - l.oz, d = Math.hypot(dx, dz) || 1;
    view.lanzado?.({ x0: l.ox + (dx / d) * MANO_ADELANTE_M, y0: l.y + MANO_M, z0: l.oz + (dz / d) * MANO_ADELANTE_M, x1: l.x, y1: l.y + 0.2, z1: l.z, ms: VUELO_MS, retrasoMs: CARGA_MS, color: COLORES3D[l.tipo], quien: l.quien });
    contar("vuelos");
    const r = window.setTimeout(() => { relojes.delete(r); if (!vivo) return; const aqui = view.puntoEnPantalla?.(l.x, l.y + 0.2, l.z) ?? null; if (aqui) bocanada(aqui, "sale"); }, CARGA_MS + Math.min(VUELO_MS, 600));
    relojes.add(r);
  }
  const alCambiar = (q: string, dato?: unknown): void => {
    if (!vivo) return;
    if (q === "caja") return; // the Bag's tab and the bar read the box through `capsulasPagina`
    if (q === "rechazado") {
      decir(String(dato)); panel.classList.add("no"); clearTimeout(noReloj); noReloj = window.setTimeout(() => panel.classList.remove("no"), NO_MS); return;
    }
    if (q === "lanzada") {
      const l = dato as Lanzada;
      if (l.mia && l.texto) decir(l.texto);
      if (!l.mia && !reducido() && view.lanzado) { volar3d(l); return; } // somebody else's: the arc in the world, from their hand (the puff when it lands)
      const aqui = view.puntoEnPantalla?.(l.x, l.y + 0.2, l.z) ?? null;
      if (!aqui) return; // landed out of sight: the announcement says it
      const desde = espalda(l);
      if (desde) volar(l.tipo, desde, aqui, () => bocanada(aqui, "sale"), reducido() ? 0 : CARGA_MS); else bocanada(aqui, "sale");
      return;
    }
    if (q === "plegada") {
      const p = dato as Plegada;
      if (p.mia && p.texto) decir(p.texto);
      const aqui = view.puntoEnPantalla?.(p.x, p.y + 0.4, p.z) ?? null;
      if (aqui) bocanada(aqui, "entra");
    }
  };
  const quitar = caja.alCambiar(alCambiar);
  capsulasPagina.enlazar({
    tipos: () => caja.tipos(), afuera: () => caja.afuera(), max: () => caja.max(),
    lanzar,
    recogerTodas: () => caja.recogerTodas(),
    describir: (tipo) => ({ nombre: nombre(tipo), color: COLORES[tipo] ?? "var(--n-texto3)" }),
    alCambiar: (fn) => caja.alCambiar((q) => { if (q === "caja") fn(); }),
  });
  void caja.pedirCaja(); // this chunk is late: the server's `caja` at join went by before it existed; ask again once

  const snapshot = () => ({ visible: false, tipos: [...caja.tipos()], fuera: caja.fuera(), afuera: caja.afuera().map((x) => x.tipo), texto, vuelos: Number(panel.dataset.vuelos), bocanadas: Number(panel.dataset.bocanadas) });
  const soltar = (): void => { vivo = false; capsulasPagina.enlazar(null); quitar(); clearTimeout(noReloj); for (const r of relojes) clearTimeout(r); relojes.clear(); for (const h of [...vuelos, ...bocanadas]) h.el.remove(); panel.remove(); estilo.remove(); };
  return { estado: snapshot, soltar, panel, caja };
}
