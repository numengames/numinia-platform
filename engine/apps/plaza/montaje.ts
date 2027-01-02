// The page's mounting contract: a piece is `montar(contexto)`, and what it borrows from the page arrives in that typed context.
// The list of pieces is montar-piezas.ts; a piece that needs something else of the page adds a field here.
import type { ClientSession } from "../../packages/client/src/index.ts";
import type { createView } from "../../packages/render/src/index.ts";
import type { catalogoDeAvatares } from "./catalogo-avatares.ts";
import type { montarSoltar } from "./soltar.ts";

export type ContextoPagina = {
  session: ClientSession;
  view: Awaited<ReturnType<typeof createView>>;
  soltar: ReturnType<typeof montarSoltar>;
  catalogoAvatares: ReturnType<typeof catalogoDeAvatares>;
  /** What the «Features» window offers to place (empty until the server says this person may). */
  colocar: NonNullable<Parameters<typeof import("./funcionalidades.ts").montarFuncionalidades>[0]["colocar"]>;
};

export type PiezaPagina = { montar(contexto: ContextoPagina): void };

/** Mounts every piece of the list, in the order of the list, with the same context. */
export function montarPiezas(piezas: readonly PiezaPagina[], contexto: ContextoPagina): void {
  for (const pieza of piezas) pieza.montar(contexto);
}
