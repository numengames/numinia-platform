// The façades of four panels that draw nothing until the world asks for them: the reader, the counters, the tribute hall's
// panel and the skill slots. None is needed for the first frame, so their code lands after it. Each paints from the
// client's current state when it mounts, so what arrived before is shown then, not lost.
import { crearPuerta, type Puerta } from "./puerta.ts";
import { decirALectores } from "./paneles.ts";

type Lectura = Parameters<typeof import("./lectura.ts").montarLectura>[0];
type Contadores = Parameters<typeof import("./contadores.ts").montarContadores>[0];
type Ancestros = Parameters<typeof import("./ancestros.ts").montarAncestros>[0];
type Combate = Parameters<typeof import("./combate.ts").montarCombate>[0];

/** A change that needs the piece asks again after a failed load; while the first load waits for the frame it does nothing. */
function conReintento<T>(cargar: () => Promise<T>, nombre: string, oir: (pedir: () => void) => () => void): Puerta<T> {
  let fallo = false;
  const puerta = crearPuerta<T>(async () => {
    try { const r = await cargar(); dejar(); return r; } catch (e) { fallo = true; throw e; }
  }, nombre);
  const dejar = oir(() => { if (fallo) { fallo = false; void puerta.cargarYa().catch(() => {}); } });
  return puerta;
}

export function montarLecturaPuerta(o: Lectura): void {
  conReintento(async () => { const r = (await import("./lectura.ts")).montarLectura(o); r.pintar(); return r; }, "lectura", (pedir) => o.lectura.alCambiar(pedir));
}

export function montarContadoresPuerta(o: Contadores): ReturnType<typeof import("./contadores.ts").montarContadores> {
  const p = conReintento(async () => (await import("./contadores.ts")).montarContadores(o), "contadores", (pedir) => o.contadores.alCambiar(pedir));
  return { visibles: () => p.real()?.visibles() ?? [] };
}

export function montarAncestrosPuerta(o: Ancestros): ReturnType<typeof import("./ancestros.ts").montarAncestros> {
  const p = conReintento(async () => (await import("./ancestros.ts")).montarAncestros(o), "ancestros", (pedir) => o.ancestros.alCambiar(pedir));
  return { abierto: () => p.real()?.abierto() ?? false, cerrar: () => p.real()?.cerrar(), paneles: () => p.real()?.paneles() ?? 0 };
}

/** Until the slots are here a refusal by the server is still said. */
export function montarCombatePuerta(o: Combate): void {
  const callar = o.lucha.alRechazar((motivo) => (o.decir ?? decirALectores)(motivo));
  conReintento(async () => { const m = await import("./combate.ts"); callar(); return m.montarCombate(o); }, "combate", (pedir) => o.lucha.alCambiar(pedir));
}
