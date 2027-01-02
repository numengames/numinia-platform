// encendido — how a piece says what turns it on and off in a world (every features/*/feature.ts declares it: test/encendido.test.ts).
// A declaration only: nothing reads it to decide whether a piece runs, and it is not in the catalog.
import type { Issue } from "../../core/src/index.ts";

/** "funciones" = the world's list of functions (features/funciones, the standard way) · "fichero" = the world's own files for
 * this piece (with or without a live verb that writes them) · "fija" = nothing turns it off. The last two say why. */
export const ENCENDIDOS = ["funciones", "fichero", "fija"] as const;
export type Encendido = (typeof ENCENDIDOS)[number];
export const ENCENDIDO_MOTIVO_MAX = 160;

/** The problems of a declaration's `encendido` and `encendidoMotivo`; none when both are absent. */
export function validarEncendido(encendido: unknown, motivo: unknown, id: string): Issue[] {
  if (encendido === undefined) return motivo === undefined ? [] : [{ path: `${id}.encendido`, message: `encendidoMotivo explains an encendido: add one of ${ENCENDIDOS.join(", ")}` }];
  if (!(ENCENDIDOS as readonly unknown[]).includes(encendido)) return [{ path: `${id}.encendido`, message: `one of ${ENCENDIDOS.join(", ")}: what turns this piece on in a world` }];
  if (encendido === "funciones") return motivo === undefined ? [] : [{ path: `${id}.encendidoMotivo`, message: "the list of functions is the standard way: leave encendidoMotivo out" }];
  const bien = typeof motivo === "string" && motivo.trim() !== "" && motivo.length <= ENCENDIDO_MOTIVO_MAX;
  return bien ? [] : [{ path: `${id}.encendidoMotivo`, message: `say in 1-${ENCENDIDO_MOTIVO_MAX} characters why this piece is not on the list of functions` }];
}
