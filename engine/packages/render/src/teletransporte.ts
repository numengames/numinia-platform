// teletransporte (N16, look EFX3): the clock of a trip — who is leaving or arriving, how narrow their body is, how dark the
// traveller's view is — kept in plain numbers (teletransporte-politica.ts, tested). What is drawn (the ring, the crisp
// column, the sparks and the blink's black quad) lives in teletransporte-luz.ts, fetched with the first trip, so a world where
// nobody travels never downloads it. Others see the body narrow to a line and a column on the ground; the traveller sees a
// blink to dark and appears at the new spot (the camera never glides). Nothing runs per frame while nobody travels.
import type * as THREE from "three/webgpu";
import type { Nivel } from "./calidad.ts";
import type { LuzVista } from "./teletransporte-luz.ts";
import { LUCES_MAX, luzDura, cuerpoAjeno, cuerpoPropio, parpadeo } from "./teletransporte-politica.ts";
import type { Ciclo } from "./teletransporte-politica.ts";

export type Clave = number | "self";
export type Luz = { tipo: "sale" | "llega"; x: number; y: number; z: number; variante: number; clave: Clave };

export function crearTeletransporte(h: { world: THREE.Object3D; nivel: () => Nivel; /** V7: may the sparks play now? (false when the flash limiter says no) */ luzPermitida?: () => boolean; /** «reduce motion»: the column and ring only fade, the body is cut, no sparks (asked every frame while a trip plays) */ reducido?: () => boolean; /** wall clock in ms (tests pass their own) */ ahora?: () => number }) {
  const ciclos = new Map<Clave, Ciclo>();
  const pendientes: { tipo: "sale" | "llega"; x: number; y: number; z: number; desde: number }[] = [];
  const ahora = h.ahora ?? (() => performance.now());
  let reloj = 0, lanzadas = 0, saltadas = 0, oscuro = 0, marca = ahora();
  /** The server's two moments come in wall time; frames may be late (a busy device): bring the clock up to the moment before placing one, so a blink is never cut to nothing because no frame ran between `sale` and `llega`. */
  const adelantar = (): void => { const n = ahora(); reloj += Math.min(1, Math.max(0, (n - marca) / 1000)); marca = n; };
  let vista: LuzVista | null = null, carga: Promise<void> | null = null;
  const cargar = (): Promise<void> => (carga ??= import("./teletransporte-luz.ts").then((m) => {
    vista = m.crearLuz({ world: h.world, nivel: h.nivel });
    for (const p of pendientes) if (reloj - p.desde < luzDura(p.tipo)) vista.encender({ tipo: p.tipo, x: p.x, y: p.y, z: p.z, t0: reloj - p.desde });
    pendientes.length = 0;
  }).catch((e) => { pendientes.length = 0; console.warn(`[teletransporte] no se pudo cargar la luz: ${String((e as Error)?.message ?? e)}`); }));
  /** For checks: the most bodies narrowed / hidden and the darkest blink seen since the last `reiniciarPicos` (measured at each frame and at each server moment, so a short look is not missed by a slow sampler). */
  const pico = { estrechos: 0, ocultos: 0, oscuro: 0 };
  const cuenta = (): { ocultos: number; estrechos: number } => {
    let ocultos = 0, estrechos = 0;
    const red = h.reducido?.() === true;
    for (const [k, c] of ciclos) { const b = cuerpoDe(k, c, red); if (b.fin) continue; if (!b.visible) ocultos++; else if (b.sx < 1) estrechos++; }
    return { ocultos, estrechos };
  };
  const medir = (): void => {
    const c = cuenta(), propio = ciclos.get("self");
    pico.estrechos = Math.max(pico.estrechos, c.estrechos); pico.ocultos = Math.max(pico.ocultos, c.ocultos);
    if (propio) pico.oscuro = Math.max(pico.oscuro, parpadeo(propio, reloj));
  };
  const cuerpoDe = (k: Clave, c: Ciclo, red: boolean) => (k === "self" ? cuerpoPropio(c, reloj) : cuerpoAjeno(c, reloj, red));

  return {
    /** A moment of a trip here (from the server's `sale` / `llega`): the body starts narrowing / growing, the traveller's blink starts, a light is placed (none on tier D). */
    lanzar(l: Luz): void {
      if (ciclos.size) { adelantar(); medir(); } else marca = ahora();
      if (l.tipo === "sale") ciclos.set(l.clave, { sale: reloj, llega: null });
      else { const c = ciclos.get(l.clave); if (c && c.llega === null) c.llega = reloj; else ciclos.set(l.clave, { sale: -Infinity, llega: reloj }); }
      medir();
      if (l.clave === "self" && !vista) void cargar();       // the blink needs its quad, on every tier
      if (!LUCES_MAX[h.nivel()] || ![l.x, l.y, l.z].every(Number.isFinite)) { saltadas++; return; }
      if (vista) { if (vista.encender({ tipo: l.tipo, x: l.x, y: l.y, z: l.z, t0: 0 })) lanzadas++; else saltadas++; return; }
      lanzadas++;
      if (pendientes.length < 8) pendientes.push({ tipo: l.tipo, x: l.x, y: l.y, z: l.z, desde: reloj });
      void cargar();
    },
    /** Fetch the drawing ahead (a world that lets people travel calls this once, so the first trip is not drawn late). */
    precargar(): void { void cargar(); },
    /** Every frame (s): advance the clock, forget the finished trips, place the lights and the blink. Free when nothing plays. */
    actualizar(dt: number): void {
      if (!ciclos.size && !vista?.ocupado()) return;
      const d = Math.min(0.1, Math.max(0, dt));
      reloj += d; marca = ahora();
      const red = h.reducido?.() === true, propio = ciclos.get("self");
      oscuro = propio ? parpadeo(propio, reloj) : 0;
      for (const [k, c] of ciclos) if (cuerpoDe(k, c, red).fin) ciclos.delete(k);
      medir();
      vista?.actualizar(d, red, !h.luzPermitida || h.luzPermitida(), oscuro);
    },
    /** For each body a trip touches this frame: its x/z scale, y scale and whether it is drawn (`k` = "self" for you: hidden, never narrowed). */
    paraCada(f: (k: Clave, sx: number, sy: number, visible: boolean) => void): void {
      const red = h.reducido?.() === true;
      for (const [k, c] of ciclos) { const b = cuerpoDe(k, c, red); if (!b.fin) f(k, b.sx, b.sy, b.visible); }
    },
    /** A trip or its light is on (keep drawing frames). */
    ocupado: (): boolean => ciclos.size > 0 || !!vista?.ocupado(),
    /** For checks: lights on now, lights placed and skipped since the start, bodies hidden / narrowed now, the blink's darkness, the lights allowed at once. */
    estado: () => ({ activas: vista?.activas() ?? 0, lanzadas, saltadas, ...cuenta(), oscuro, picos: { ...pico }, max: LUCES_MAX[h.nivel()], cargada: vista !== null }),
    /** For checks: forget the peaks (start measuring a new look). */
    reiniciarPicos: (): void => { pico.estrechos = 0; pico.ocultos = 0; pico.oscuro = 0; },
  };
}
