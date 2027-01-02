// Fetch the ring renderer only for enabled worlds with a surface to answer.
import type { HReactivo, Reactivo } from "./reactivo.ts";
import { crearPasosCercanos, type Neighbor } from "./reactivo-pasos.ts";

export type HReactivoPerezoso = HReactivo & {
  activo: () => boolean;
  elementos: HReactivo["elementos"] & { hayAgua(): boolean };
  caminos: HReactivo["caminos"] & { hay(): boolean };
};
type Modulo = { crearReactivo(h: HReactivo): Reactivo };

export function crearReactivoPerezoso(h: HReactivoPerezoso, traer: () => Promise<Modulo> = () => import("./reactivo.ts")) {
  let modulo: Modulo | undefined, real: Reactivo | undefined, pedido = false;
  const nearby = crearPasosCercanos();
  const empty: readonly Neighbor[] = [];
  let list = empty, dirty = false;
  let lastX = NaN, lastZ = NaN, lastY = NaN, lastTier = "";
  const probe = (x: number, z: number) => h.sim?.(x, z) !== undefined;
  return {
    // Reuse the placement pass's change flag. XR frames between snapshots never replay a step.
    sync(players: readonly Neighbor[], changed: boolean): void {
      list = players;
      dirty ||= changed;
    },
    actualizar(dt: number): void {
      if (!h.activo()) {
        if (lastTier) { real?.dispose(); real = undefined; nearby.clear(); lastTier = ""; }
        list = empty; dirty = false;
        return;
      }
      const tier = h.nivel(), me = h.yo();
      if (!me || tier === "D" || h.quieto()) {
        nearby.clear(); lastX = NaN; list = empty; dirty = false;
        real?.actualizar(dt);
        return;
      }
      if (tier !== lastTier) { nearby.clear(); lastTier = tier; lastX = NaN; }
      const moved = lastX !== me.x || lastZ !== me.z || lastY !== (me.y ?? 0);
      if (dirty || moved) {
        dirty = false;
        lastX = me.x; lastZ = me.z; lastY = me.y ?? 0;
        const cold = !pedido && !modulo;
        const surface = cold && (h.caminos.hay() || h.elementos.hayAgua() || !!h.naturaleza.estanque || (moved && probe(me.x, me.z)));
        const water = nearby.sample(me, list, tier, cold && !surface && h.sim ? probe : undefined);
        if (surface || water) {
          pedido = true;
          void traer().then(m => { modulo = m; }).catch(() => {}); // optional chunk
        }
      }
      if (modulo) {
        real ??= modulo.crearReactivo(h);
        real.actualizar(dt, nearby.steps.length ? nearby.steps : undefined);
      }
      if (nearby.steps.length) nearby.steps.length = 0;
    },
    ocupado: (): boolean => real?.ocupado() ?? false,
  };
}
