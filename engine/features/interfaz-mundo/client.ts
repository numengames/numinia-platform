// interfaz-mundo — client part: the world's layer of screen spots as the server last said it, whether THIS person may fix it, and a way to ask.
// `fuente` has the shape of apps/plaza/capa-mundo.ts `FuenteCapaMundo`: main.ts hands it to `conectarCapaMundo`. It only asks: the server checks
// who and what, writes entorno/interfaz.json and every page — this one too — applies the new state through the same `onChange`.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { leerInterfaz } from "../../packages/feature/src/sitios.ts";
import type { InterfazMundo } from "../../packages/feature/src/sitios.ts";
import { INTERFAZ, MAX_BYTES, interfazMundo, partir, unir } from "./feature.ts";

type Resultado = { ok: true } | { ok: false; why: string };

/** One per page (tests make one per client). */
export function crearCliente() {
  let api: ClientApi | null = null;
  const oyentes: (() => void)[] = [];
  const estado = { puede: false, ultimoRechazo: "", ultimoAviso: "", cambios: 0 };
  /** The layer as the server said: the parsed JSON (an object; {} = says nothing), or undefined when this server has no piece or its text does not read. */
  const actual = (): unknown => {
    const v = api?.state.get(INTERFAZ);
    if (!v) return undefined;
    const t = unir(v);
    if (!t) return {};
    try { return JSON.parse(t); } catch { return undefined; }
  };
  const fuente = {
    estado,
    actual,
    /** May this person fix the world's spots (the server told them). */
    puede: (): boolean => estado.puede,
    /** Ask the server to make `capa` the world's layer. Checks the shape here only to answer at once; the server checks again. */
    guardar: (capa: InterfazMundo): Resultado => {
      if (!api) return { ok: false, why: tx("the page has not started yet", "la página aún no ha arrancado") };
      const r = leerInterfaz(capa);
      if (!r.ok) return { ok: false, why: r.issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join("; ") };
      const sinNada = !Object.values(r.value).some((x) => (Array.isArray(x) ? x.length : Object.keys(x).length));
      const partes = partir(sinNada ? "{}" : JSON.stringify(r.value));
      if (!partes) return { ok: false, why: tx(`the layer takes more than ${MAX_BYTES} bytes`, `la capa ocupa más de ${MAX_BYTES} bytes`) };
      return api.send("fijar", partes);
    },
    /** Be told when it changes (on arrival and after every save, from anybody). Returns the way to stop. */
    alCambiar: (fn: () => void): (() => void) => { oyentes.push(fn); return () => { const i = oyentes.indexOf(fn); if (i >= 0) oyentes.splice(i, 1); }; },
  };
  const part = clientPart(interfazMundo, (a) => {
    api = a;
    a.state.onChange((key) => { if (key !== INTERFAZ) return; estado.cambios++; for (const fn of [...oyentes]) { try { fn(); } catch { /* a listener never breaks the others */ } } });
    a.on("permiso", (m) => { estado.puede = m.fijar === true; });
    a.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); });
    a.on("cambiado", (m) => { estado.ultimoAviso = String(m.entradas); });
  });
  return { part, fuente };
}

const pagina = crearCliente();
export const fuente = pagina.fuente;
export default pagina.part;
