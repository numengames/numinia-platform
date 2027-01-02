// lectura — client part (v1). It keeps what the server says (the readings in the shared state, the page you are on) and exposes a small
// controller the page's reader (apps/plaza/lectura.ts), the switch and an agent drive. It only asks: the server decides which page may
// come next and when it counts as read. The page text arrives only for you, in the event `pagina`; nothing here touches the DOM.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi } from "../../packages/feature/src/index.ts";
import { lectura } from "./feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export type Abierta = { id: string; n: number; de: number; maxima: number; leida: boolean; titulo: string; subtitulo: string; texto: string };
export type Cambio = "lecturas" | "pagina" | "fin" | "cerrado" | "permiso" | "rechazado";
type Res = { ok: true } | { ok: false; why: string };
const sinFuncion = (): Res => ({ ok: false, why: tx("the lectura feature is not on this server", "la función lectura no está en este servidor") });
/** A text that came in both languages: the page's language, the other one when empty. */
const en2 = (en: unknown, es: unknown): string => String(tx(String(en || es), String(es || en)));

const unir = (m: Record<string, unknown>, l: "es" | "en"): string => [1, 2, 3, 4].map((i) => String(m[`${l}${i}`] ?? "")).join("");

export function crearCliente() {
  let A: ClientApi | null = null;
  const estado = { puede: false, ultimoRechazo: "" };
  let abierta: Abierta | null = null;
  const oyentes = new Set<(q: Cambio, id: string) => void>();
  const avisar = (q: Cambio, id = "") => { for (const f of oyentes) { try { f(q, id); } catch { /* a page's listener must not stop the rest */ } } };
  const lista = () => (A ? A.state.keys().sort().map((id) => { const v = A!.state.get(id)!; return { id, nombre: en2(v.nombreEn, v.nombre), x: Number(v.x), z: Number(v.z), radio: Number(v.radio), paginas: Number(v.paginas) }; }) : []);
  const ctl = {
    estado,
    /** The readings of this world (none when the piece is off). Names only: the text is never in the shared state. */
    lista,
    /** The reading open for this person now, with the current page's text (or null). Texts are in the page's language. */
    abierta: (): Abierta | null => abierta,
    leer: (id: string): Res => (A ? A.send("leer", { id }) : sinFuncion()),
    pagina: (n: number): Res => (A && abierta ? A.send("pagina", { id: abierta.id, n }) : sinFuncion()),
    siguiente: (): Res => (abierta && abierta.n < abierta.de ? ctl.pagina(abierta.n + 1) : { ok: false, why: tx("this is the last page", "es la última página") }),
    anterior: (): Res => (abierta && abierta.n > 1 ? ctl.pagina(abierta.n - 1) : { ok: false, why: tx("this is the first page", "es la primera página") }),
    cerrar: (): Res => { if (!A || !abierta) return { ok: true }; const id = abierta.id; abierta = null; avisar("cerrado", id); return A.send("cerrar", { id }); },
    /** The switch of the Features window: only asks (the server checks who and keeps it in lecturas.json); `activa` follows the server's state. */
    interruptor: {
      estado,
      activa: (): boolean => (A ? A.state.keys().length > 0 : false),
      poner: (activa: boolean): Res => (A ? A.send("encender", { activa }) : sinFuncion()),
    },
    alCambiar: (f: (q: Cambio, id: string) => void) => { oyentes.add(f); return () => oyentes.delete(f); },
  };
  const parte = clientPart(lectura, (a) => {
    A = a;
    a.on("pagina", (m) => {
      abierta = { id: String(m.id), n: Number(m.n), de: Number(m.de), maxima: Number(m.maxima), leida: m.leida === true, titulo: en2(m.tituloEn, m.titulo), subtitulo: en2(m.subtituloEn, m.subtitulo), texto: en2(unir(m, "en"), unir(m, "es")) };
      avisar("pagina", abierta.id);
    });
    a.on("fin", (m) => { if (abierta && abierta.id === String(m.id)) abierta.leida = true; avisar("fin", String(m.id)); });
    a.on("cerrado", (m) => { if (abierta && abierta.id === String(m.id)) abierta = null; avisar("cerrado", String(m.id)); });
    a.on("permiso", (m) => { estado.puede = m.encender === true; avisar("permiso"); });
    a.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); avisar("rechazado"); });
    a.state.onChange((k, v) => { if (!v && abierta && abierta.id === k) { const id = abierta.id; abierta = null; avisar("cerrado", id); } avisar("lecturas", k); });
  });
  return { part: parte, lectura: ctl };
}

const pagina = crearCliente();
export const lecturas = pagina.lectura;
export const interruptor = pagina.lectura.interruptor;
export default pagina.part;
