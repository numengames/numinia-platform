// disparadores — whose things and whose cables: may a cable change that thing (`ajeno`), who placed each cable
// (the signature kept in the piece's store) and whether it is somebody else's (`deOtro`).
import { quitarFirmas } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import type { Receptor } from "./esquema.ts";

/** Call once while the part is set up: it also registers the forgetting of an erased person. */
export const crearAutoria = (api: ServerApi) => {
  /** A06-M8: whose things a cable may change is the owner-keeper's answer (features/objetos listens `tocaria`; true = veto). Every verb that makes
   * or changes a cable asks here with all its receivers; pressing or walking into one somebody else made does not. */
  const CAMBIAN: readonly string[] = ["muestra", "oculta", "mueve"];
  const ajeno = (e: number, ...listas: (readonly Receptor[])[]) =>
    listas.flat().some((r) => CAMBIAN.includes(r.accion) && api.emit("tocaria", { quien: e, objeto: String((r as { objeto?: string }).objeto) }, "server") > 0);

  // ---- AC-M6B: who placed each cable (`a:<id>`: the stable id, never a name) ------------------------------------
  /** An AI without the owner's setting («construir-ajeno») only changes or deletes the cables it placed; one that nobody
   * signed (older, or from the world's file) is somebody else's. People are not limited by this. */
  type Firma = { autor: string | null; cuando: string };
  const firmaDe = (id: string) => api.store.get(`a:${id}`) as Firma | undefined;
  const dejarFirma = (id: string, f: Firma | undefined) => { if (f) api.store.set(`a:${id}`, f); else api.store.delete(`a:${id}`); };
  const firmar = (e: number, id: string) => dejarFirma(id, { autor: api.who(e)?.id ?? null, cuando: new Date().toISOString() });
  const deOtro = (e: number, id: string) => {
    const q = api.who(e)?.id;
    return q?.startsWith("ia-") === true && !api.puede(e, "construir-ajeno") && firmaDe(id)?.autor !== q;
  };
  const olvidados = new Set<string>(); // erased people: an undo must not sign for them again
  api.onPersona({ olvidar: (id) => { olvidados.add(id); quitarFirmas(api.store, "a:", id); } });
  return { ajeno, firmaDe, dejarFirma, firmar, deOtro, olvidados };
};
export type Autoria = ReturnType<typeof crearAutoria>;
