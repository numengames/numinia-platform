// vuelo — client part (H2, MOV1): nothing to draw. The refusal («En este mundo no se vuela…») reaches the aria-live region through the
// engine like every announced event; the page only asks (`volar`), the server decides. MOV1: the server also says, to you alone, whether
// you may fly (`permiso`): the phone shows its «Volar» button by it (apps/plaza/vuelo-toque.ts). Asking without permission still gets nothing.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { vuelo } from "./feature.ts";

type Res = { ok: true } | { ok: false; why: string };

/** One per page (tests make one per client). */
export function crearVueloCliente() {
  let api: ClientApi | null = null;
  let puede = false;
  const oyentes = new Set<() => void>();
  const pagina = {
    /** May this person fly now by the world's rule or a grant (the server said so; it checks again on every order). */
    puede: (): boolean => puede,
    /** Take off (`true`) or land (`false`). Only asks: the server decides and the refusal is read aloud. */
    volar: (activa: boolean): Res => api?.send("volar", { activa }) ?? { ok: false, why: tx("the page has not started yet", "la página aún no ha arrancado") },
    alCambiar: (fn: () => void): (() => void) => { oyentes.add(fn); return () => { oyentes.delete(fn); }; },
  };
  const part = clientPart(vuelo, (a) => {
    api = a;
    a.on("permiso", (m) => { const ahora = m.puede === true; if (ahora === puede) return; puede = ahora; for (const fn of oyentes) fn(); });
  });
  return { part, vuelo: pagina };
}

const pagina = crearVueloCliente();
export const vueloDePagina = pagina.vuelo;
export default pagina.part;
