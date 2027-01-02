// interacciones.json (numinia-engine/interacciones@1: doors, buttons and things to pick up; `manos: 2` = two hands), shared by the three
// pieces that read it: parsed and complained about once per world, whichever of them loads first.
import { descartar } from "../packages/feature/src/descartes.ts";
import type { WorldData } from "../packages/feature/src/index.ts";

export const interaccionesDelMundo = (w: WorldData) => w.shared("interacciones", () => {
  const crudo = w.read("interacciones.json") as { puertas?: unknown; botones?: unknown; cosas?: unknown; manos?: unknown } | null | undefined;
  const inter = { puertas: crudo?.puertas, botones: crudo?.botones, cosas: crudo?.cosas, manos: crudo?.manos };
  if (crudo !== undefined && !Array.isArray(inter.puertas) && !Array.isArray(inter.botones) && !Array.isArray(inter.cosas)) w.log(`[mundo] interacciones.json no tiene ninguna lista "puertas", "botones" o "cosas" (no pongo nada): ${JSON.stringify(crudo).slice(0, 160)}`);
  for (const [ruta, v] of Object.entries(inter)) if (ruta !== "manos" && v !== undefined && !Array.isArray(v)) descartar({ fichero: "interacciones.json", ruta, motivo: "must be a list" });
  return inter;
});
