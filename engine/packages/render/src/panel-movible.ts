// panel-movible — the headset drag shared by every panel that can be taken by a handle, as pure numbers (no three.js; tested in node:
// test/condiciones-vr.test.ts). Moved here, unchanged, from condiciones-vr-geom.ts (where it was written for the entry bubble's top bar);
// condiciones-vr-geom.ts re-exports it so the old import paths keep working.

export type V3 = { x: number; y: number; z: number };
// c8: a panel is taken by its handle (bar) and put where you want it.
// The SAME gesture as every other thing you move in VR (apps/plaza/constructor-xr.ts): point with the ray and HOLD the trigger (or the
// pinch of a tracked hand) on it; while held it follows where that hand points, at the distance it was taken; letting go leaves it there.
// It always faces the head (upright, like when it first came up). It stays between ARRASTRE.minM and maxM from the head (horizontally)
// and within a comfortable height, so it is never lost inside you or out of reach of the eyes.
export const ARRASTRE = { minM: 0.6, maxM: 2, bajoM: 0.8, altoM: 0.6, ptoMinM: 0.3, ptoMaxM: 6 } as const;
export type LadoMano = "izq" | "der";
/** What one hand says each frame: the trigger/pinch held, whether its ray is on the bar, and the ray (world) or null. */
export type EntradaMano = { lado: LadoMano; gatillo: boolean; apuntaBarra: boolean; rayo: { origen: V3; dir: V3 } | null };
export type EstadoArrastre = { antes: Record<LadoMano, boolean>; lado: LadoMano | null; dist: number; desfase: V3 };
export const arrastreInicio = (): EstadoArrastre => ({ antes: { izq: false, der: false }, lado: null, dist: 0, desfase: { x: 0, y: 0, z: 0 } });

/** C9: where a panel is born, the one rule behind the four birth spots (menu, object card, conversation, conditions): `dist` metres ahead along the
 *  FLATTENED gaze, `bajo` metres below the eyes, turned `giro` radians to the left about the vertical axis (0 = straight ahead). A gaze straight
 *  up or down has no direction: it is taken as straight ahead (−z). Pure: world coordinates in, out. */
export function colocarDelante(ojo: V3, mira: { x: number; z: number }, o: { dist: number; bajo: number; giro?: number }): V3 {
  let dx = mira.x, dz = mira.z; const n = Math.hypot(dx, dz);
  if (n < 1e-6) { dx = 0; dz = -1; } else { dx /= n; dz /= n; }
  if (o.giro) { const c = Math.cos(o.giro), s = Math.sin(o.giro), x = dx * c + dz * s; dz = -dx * s + dz * c; dx = x; }
  return { x: ojo.x + dx * o.dist, y: ojo.y - o.bajo, z: ojo.z + dz * o.dist };
}

/** `p` brought inside the allowed ring around the head (horizontal distance 0,6–2 m, height eye −0,8 … +0,6 m). */
export function limitarPanel(p: V3, ojo: V3): V3 {
  let dx = p.x - ojo.x, dz = p.z - ojo.z; const n = Math.hypot(dx, dz);
  if (n < 1e-4) { dx = 0; dz = -1; } else { dx /= n; dz /= n; }
  const d = Math.max(ARRASTRE.minM, Math.min(ARRASTRE.maxM, n));
  return { x: ojo.x + dx * d, y: Math.max(ojo.y - ARRASTRE.bajoM, Math.min(ojo.y + ARRASTRE.altoM, p.y)), z: ojo.z + dz * d };
}
/** One frame of the drag. `panel` = where it stands, `ojo` = the head. `pos` is where it must be now (null: leave it); `evento` says
 * when a hand takes it («coge») or lets it go («suelta»). A hand takes it only when its trigger goes DOWN while its ray is on the bar
 * (a trigger held while sliding onto it does nothing: like every other press). */
export function arrastrePaso(e: EstadoArrastre, manos: readonly EntradaMano[], panel: V3, ojo: V3): { estado: EstadoArrastre; pos: V3 | null; evento: "coge" | "suelta" | null; lado: LadoMano | null } {
  const antes = { izq: false, der: false };
  for (const m of manos) antes[m.lado] = m.gatillo;
  if (e.lado) {
    const m = manos.find((x) => x.lado === e.lado);
    if (!m || !m.gatillo || !m.rayo) return { estado: { ...arrastreInicio(), antes }, pos: null, evento: "suelta", lado: e.lado };
    const d = e.dist;
    const p = limitarPanel({ x: m.rayo.origen.x + m.rayo.dir.x * d + e.desfase.x, y: m.rayo.origen.y + m.rayo.dir.y * d + e.desfase.y, z: m.rayo.origen.z + m.rayo.dir.z * d + e.desfase.z }, ojo);
    return { estado: { ...e, antes }, pos: p, evento: null, lado: e.lado };
  }
  for (const m of manos) {
    if (!m.gatillo || e.antes[m.lado] || !m.apuntaBarra || !m.rayo) continue;
    const { origen: o, dir } = m.rayo;
    const d = Math.max(ARRASTRE.ptoMinM, Math.min(ARRASTRE.ptoMaxM, (panel.x - o.x) * dir.x + (panel.y - o.y) * dir.y + (panel.z - o.z) * dir.z));
    const desfase = { x: panel.x - (o.x + dir.x * d), y: panel.y - (o.y + dir.y * d), z: panel.z - (o.z + dir.z * d) };
    return { estado: { antes, lado: m.lado, dist: d, desfase }, pos: null, evento: "coge", lado: m.lado };
  }
  return { estado: { ...e, antes }, pos: null, evento: null, lado: null };
}

// ── C2: one drag manager for every panel that declares a handle ──
/** What a panel declares to be movable by hand: the row of its handle (as its `fila(uv)` reports it), where it stands, and how to put
 * it somewhere (`ojo` = the head, so it ends facing it). `agarra` is optional: told when a hand takes it / lets it go (to redraw it). */
export type Asa = { fila: number; pos(): V3; poner(p: V3, ojo: V3): void; agarra?(si: boolean, lado: LadoMano): void };
/** What one hand says this frame to the manager: trigger/pinch held, its ray, and WHICH panel (by identity) and row its ray points at. */
export type ManoGestor<K> = { lado: LadoMano; gatillo: boolean; rayo: { origen: V3; dir: V3 } | null; apunta: { panel: K; fila: number } | null };
export type PanelConAsa<K> = { clave: K; asa: Asa };
/** C7: how long after a tap on a handle (trigger down and up without moving the panel) a second press still counts as a double trigger (ms),
 *  and how far (m) a held panel must travel to count as moved at all: a tap leaves the hand's tremor, not a new spot. */
export const DOBLE_GATILLO_MS = 450, MOVIDO_MIN_M = 0.05;
/** What the manager tells its owner (C7): a hand let go of a panel (`movido`: it really travelled, so its spot is worth keeping), or a double
 *  trigger on a handle asked for the panel to go back to its own place. `ahora` is the clock (ms), injectable for tests. */
export type OpcionesGestor<K> = { alSoltar?(clave: K, movido: boolean, lado: LadoMano): void; alVolver?(clave: K): void; ahora?(): number };
export type GestorArrastre<K> = {
  /** One frame. Only one panel is ever held: while one is, the others are not even looked at. Returns the held panel (or null). */
  paso(paneles: readonly PanelConAsa<K>[], manos: readonly ManoGestor<K>[], ojo: V3): K | null;
  /** The panel held now, or null. */
  readonly activo: K | null;
  /** Forget everything (leaving VR). */
  reiniciar(): void;
};
export function crearGestorArrastre<K>(op: OpcionesGestor<K> = {}): GestorArrastre<K> {
  let est = arrastreInicio(), activo: K | null = null;
  let inicio: V3 | null = null, movido = false; // where the held panel stood when it was taken, and whether it travelled since
  let toque: { clave: K; en: number } | null = null; // the last tap on a handle that did not move its panel
  const ahora = op.ahora ?? (() => performance.now());
  const manosPara = (clave: K, asa: Asa, manos: readonly ManoGestor<K>[]): EntradaMano[] =>
    manos.map((m) => ({ lado: m.lado, gatillo: m.gatillo, rayo: m.rayo, apuntaBarra: !!m.apunta && m.apunta.panel === clave && m.apunta.fila === asa.fila }));
  return {
    get activo() { return activo; },
    reiniciar() { est = arrastreInicio(); activo = null; inicio = null; movido = false; toque = null; },
    paso(paneles, manos, ojo) {
      if (activo !== null) {
        const p = paneles.find((x) => x.clave === activo);
        if (!p) { est = arrastreInicio(); activo = null; inicio = null; return null; } // the held panel is gone (closed): nothing to release
        const a = arrastrePaso(est, manosPara(p.clave, p.asa, manos), p.asa.pos(), ojo);
        est = a.estado;
        if (a.pos) { p.asa.poner(a.pos, ojo); if (inicio && Math.hypot(a.pos.x - inicio.x, a.pos.y - inicio.y, a.pos.z - inicio.z) > MOVIDO_MIN_M) movido = true; }
        if (a.evento === "suelta") {
          p.asa.agarra?.(false, a.lado!); p.asa.poner(p.asa.pos(), ojo); // let go: it ends facing the head
          const clave = p.clave, fue = movido;
          activo = null; inicio = null; movido = false;
          toque = fue ? null : { clave, en: ahora() };
          try { op.alSoltar?.(clave, fue, a.lado!); } catch { /* the owner's saving must not break the drag */ }
        }
        return activo;
      }
      // every panel is asked with the SAME previous-frame trigger state (a «trigger went down» must be seen by each of them), then it is advanced once
      const antes = est.antes, ahoraManos = { izq: false, der: false };
      for (const m of manos) ahoraManos[m.lado] = m.gatillo;
      for (const p of paneles) {
        const a = arrastrePaso(est, manosPara(p.clave, p.asa, manos), p.asa.pos(), ojo);
        if (a.evento === "coge") {
          if (toque && toque.clave === p.clave && ahora() - toque.en <= DOBLE_GATILLO_MS) { // C7: a second quick trigger on the same handle: not a grab, «back to its place»
            toque = null; est = { ...a.estado, lado: null, antes: ahoraManos };
            try { op.alVolver?.(p.clave); } catch { /* the owner's reply must not break the drag */ }
            return null;
          }
          toque = null; inicio = p.asa.pos(); movido = false;
          est = a.estado; activo = p.clave; p.asa.agarra?.(true, a.lado!); return activo;
        }
        est = { ...a.estado, antes };
      }
      est = { ...est, antes: ahoraManos };
      return null;
    },
  };
}

// ── C6: «moved by the player» memory of one floating panel ──
/** Counts the moves a hand made on one panel since it opened. A panel that follows the head (the object card) stops following once it was
 * moved, until it closes; the settling pose after letting go (the manager puts the panel once more, facing the head) is not a move. */
export function crearSitioMovido() {
  let movidas = 0, agarrada = false;
  return {
    /** The manager took (`true`) or released the panel. */
    agarra(si: boolean): void { agarrada = si; },
    /** The manager put the panel somewhere: counts only while a hand holds it. */
    poner(): void { if (agarrada) movidas++; },
    /** C7: the panel was put at a spot the player or the world chose (not by a hand): it counts as moved, so it does not follow the head. */
    marcar(): void { movidas++; },
    /** The panel closed (or a new session started): forget. */
    olvidar(): void { movidas = 0; agarrada = false; },
    get movidas(): number { return movidas; },
    get agarrada(): boolean { return agarrada; },
    /** True once a hand moved it since it opened. */
    get movida(): boolean { return movidas > 0; },
  };
}
