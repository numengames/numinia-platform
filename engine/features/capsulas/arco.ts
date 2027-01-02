// capsulas — the arithmetic of the picture of a throw (CAP1), pure so a test can read it: the page's yaw as the `mira` the server reads, and the
// points of the arc a capsule flies across the screen. The page draws with them (apps/plaza/capsulas.ts); nothing here touches the world.
export type Punto = { x: number; y: number };

/** The camera's yaw (radians; forward = (-sin, -cos)) as the `mira` the server reads (degrees in [-180, 180); forward = (sin, cos)). Pure. */
export function miraDeYaw(yaw: number): number {
  const grados = Number.isFinite(yaw) ? (yaw * 180) / Math.PI + 180 : 0;
  return Math.round(((((grados + 180) % 360) + 360) % 360 - 180) * 10) / 10;
}

/** The points of a throw from `a` to `b` on the screen (px): a parabola whose top is a third of the way's length above the straight line (at least 36 px, at most 140). `pasos` + 1 points, the first is `a`, the last `b`. Pure. */
export function arco(a: Punto, b: Punto, pasos = 6): Punto[] {
  const alto = Math.max(36, Math.min(140, Math.hypot(b.x - a.x, b.y - a.y) * 0.35)), n = Math.max(2, Math.floor(pasos));
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 4 * alto * t * (1 - t) }; });
}
