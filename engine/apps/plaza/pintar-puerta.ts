// Painting's façade: pintar.ts and its brush (pincel.ts) only run when a stroke is painted (code or the VR controller),
// so they land after the first frame. A stroke asked for before that is refused with the reason, and asks for the chunk.
import { crearPuerta } from "./puerta.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import type { OpcionesPintar, Pintar } from "./pintar.ts";

export function montarPintarPuerta(o: OpcionesPintar, cargar = async () => (await import("./pintar.ts")).montarPintar): Pintar {
  const puerta = crearPuerta<Pintar>(async () => (await cargar())(o), "pintar");
  const aunNo = () => { void puerta.cargarYa().catch(() => {}); return { ok: false as const, why: tx("the brush is still loading; try again in a moment", "el pincel aún se está cargando; vuelve a probar en un momento") }; };
  return {
    empezar: (op) => puerta.real()?.empezar(op) ?? aunNo(),
    punto: (p) => puerta.real()?.punto(p) ?? aunNo(),
    soltar: async () => puerta.real()?.soltar() ?? aunNo(),
    cancelar: () => { puerta.real()?.cancelar(); },
    estado: () => puerta.real()?.estado() ?? { pintando: false, puntos: 0, trazos: 0, rechazados: 0, ultimo: "" },
  };
}
