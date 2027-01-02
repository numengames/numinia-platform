// interfaz-mundo — server part. The server decides who (`mandar`) and what is valid (`leerInterfaz`, the contract in packages/feature/src/sitios.ts),
// writes entorno/interfaz.json (atomic: the composition root's `escribir` renames a temporary file over it) and tells every page. At start it
// reads the file, tolerantly: an entry that does not read is dropped and logged with its path; the rest of the layer stays. Without a world
// folder (a test server, a bare instance) the change only lasts until restart and the state says `guardado: false`.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg } from "../../packages/feature/src/index.ts";
import { ESQUEMA_INTERFAZ, interfazSinNada, interfazVacia, leerInterfaz, leerInterfazTolerante } from "../../packages/feature/src/sitios.ts";
import type { InterfazMundo } from "../../packages/feature/src/sitios.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { FICHERO, INTERFAZ, MAX_BYTES, interfazMundo, partir, unir } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";

const cortar = (t: string, n = 230) => (new TextEncoder().encode(t).length <= n ? t : `${t.slice(0, n - 1)}…`);
export const NO_PUEDE = "Fixing where the screens sit for everybody is up to whoever rules the world: the administrator or an owner.";

/** The layer as the JSON the wire and the file carry: only the parts that say something. "" = a layer that says nothing. Pure. */
export function serializar(c: InterfazMundo): string {
  if (interfazSinNada(c)) return "";
  const o: Partial<InterfazMundo> = {};
  if (Object.keys(c.marcos).length) o.marcos = c.marcos;
  if (c.ocultos.length) o.ocultos = c.ocultos;
  if (Object.keys(c.paneles).length) o.paneles = c.paneles;
  if (Object.keys(c.vr).length) o.vr = c.vr;
  return JSON.stringify(o);
}
/** How many spots a layer fixes (for the notice). */
export const contarEntradas = (c: InterfazMundo): number => Object.keys(c.marcos).length + c.ocultos.length + Object.keys(c.paneles).length + Object.keys(c.vr).length;

/** What the page's pieces say, as a layer or why not: "" = nothing fixed; else leerInterfaz's issues with their paths. Pure. */
export function leerTexto(texto: string): { ok: true; capa: InterfazMundo } | { ok: false; texto: string } {
  if (!texto.trim()) return { ok: false, texto: "The layer is empty: send {} to remove the world's layer." };
  let crudo: unknown;
  try { crudo = JSON.parse(texto); } catch (e) { return { ok: false, texto: `The layer is not valid JSON (${(e as Error).message}).` }; }
  const r = leerInterfaz(crudo);
  if (!r.ok) {
    const lista = r.issues.slice(0, 3).map((i) => `${i.path || "(layer)"}: ${i.message}`).join("; ");
    return { ok: false, texto: cortar(`The layer was not saved — ${lista}${r.issues.length > 3 ? ` (+${r.issues.length - 3} more)` : ""}`) };
  }
  return { ok: true, capa: r.value };
}

const enMundo: WorldPart = {
  files: ["interfaz.json"],
  load: (w) => {
    return crearInterfazMundo(w.io);
  },
};
export function crearInterfazMundo(io?: EntornoMundo) {
  return serverPart(interfazMundo, (api) => {
    let capa = interfazVacia();
    const guardado = !!io?.escribir;
    const publicar = (): void => {
      const partes = partir(serializar(capa)) ?? partir("")!;
      api.state.set(INTERFAZ, { ...partes, guardado } as Msg);
    };
    // the file, tolerantly: every entry that does not read is logged with its path and dropped; the rest stays
    const crudo = io?.leer ? io.leer(FICHERO) : undefined;
    if (crudo !== undefined) {
      const r = leerInterfaz(crudo);
      if (!r.ok) for (const i of r.issues) api.log(`[mundo] ${FICHERO}: ${i.path || "(file)"}: ${i.message} (that part is not used)`);
      capa = leerInterfazTolerante(crudo);
      if (new TextEncoder().encode(serializar(capa)).length > MAX_BYTES) {
        api.log(`[mundo] ${FICHERO}: the layer is over ${MAX_BYTES} bytes and cannot travel to the pages: not used; drop entries you do not need`);
        capa = interfazVacia();
      }
    }
    publicar();
    const decir = (e: number) => api.emit("permiso", { fijar: api.puede(e, "mandar") }, { to: e });
    api.onJoin(decir);
    api.onIdentify((e) => decir(e));
    api.listen("roles", "cambio", (m) => { decir(Number(m.quien)); return true; });
    const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: cortar(motivo) }, { to: e }); return false; };
    api.on("fijar", (e, m) => {
      if (!api.puede(e, "mandar")) return rechazar(e, NO_PUEDE);
      const r = leerTexto(unir(m));
      if (!r.ok) return rechazar(e, r.texto);
      const texto = serializar(r.capa);
      if (new TextEncoder().encode(texto).length > MAX_BYTES) return rechazar(e, `The layer takes more than ${MAX_BYTES} bytes: keep fewer entries.`);
      if (io?.escribir) {
        try { io.escribir(FICHERO, { schema: ESQUEMA_INTERFAZ, ...r.capa }); }
        catch (err) { api.log(`[mundo] no pude escribir ${FICHERO} (pedido de la entidad ${e}): ${(err as Error).message}`); return rechazar(e, `The layer could not be written (${(err as NodeJS.ErrnoException).code ?? "error"}; the server log has more): nothing changed.`); }
      }
      capa = r.capa;
      publicar();
      api.emit("cambiado", { entradas: contarEntradas(capa) }, "all");
      return true;
    });
  }, enMundo);
}

/** Without a world folder (a test server, a bench): kept in memory only. */
export default crearInterfazMundo();
