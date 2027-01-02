// clave — client part: the questions as data and the controller a page module (apps/plaza/clave.ts) or an agent drives.
// It only asks: the server decides. The answer typed never stays here.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi } from "../../packages/feature/src/index.ts";
import { clave } from "./feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export type Pregunta = { id: string; es: string; en: string };
export type Cambio = "preguntas" | "acierto" | "fallo" | "rechazado";
export type Res = { ok: true } | { ok: false; why: string };

export function crearCliente() {
  let api: ClientApi | null = null;
  const estado = { ultimoAcierto: "", ultimoFallo: "", ultimaEspera: 0, ultimoRechazo: "" };
  const oyentes = new Set<(q: Cambio, id: string) => void>();
  const avisar = (q: Cambio, id = "") => { for (const f of oyentes) { try { f(q, id); } catch { /* a page's listener must not stop the rest */ } } };
  const ctl = {
    estado,
    /** Every question of the world (never an answer). */
    preguntas(): Pregunta[] {
      if (!api) return [];
      return api.state.keys().sort().map((id) => { const v = api!.state.get(id)!; return { id, es: String(v.es ?? ""), en: String(v.en ?? "") }; });
    },
    /** The question text in `idioma` («es» / «en»; anything else reads English), or "" when the world has no such clave. */
    pregunta(id: string, idioma: string): string { const p = ctl.preguntas().find((x) => x.id === id); return p ? (idioma === "es" ? p.es : p.en) || p.es || p.en : ""; },
    /** Send a typed answer. The server normalises it and says right or wrong. */
    responder: (id: string, texto: string): Res => api?.send("responder", { id, texto }) ?? { ok: false, why: tx("the page has not started yet", "la página aún no ha arrancado") },
    alCambiar: (f: (q: Cambio, id: string) => void) => { oyentes.add(f); return () => oyentes.delete(f); },
  };
  const part = clientPart(clave, (a) => {
    api = a;
    a.on("acierto", (m) => { estado.ultimoAcierto = String(m.id); avisar("acierto", String(m.id)); });
    a.on("fallo", (m) => { estado.ultimoFallo = String(m.aviso); estado.ultimaEspera = Number(m.esperaS ?? 0); avisar("fallo", String(m.id)); });
    a.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); avisar("rechazado"); });
    a.state.onChange(() => avisar("preguntas"));
  });
  return { part, clave: ctl };
}

const pagina = crearCliente();
export const claves = pagina.clave;
export default pagina.part;
