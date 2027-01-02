// informe: what THIS player did in this visit, as one self-contained HTML file that carries its `informe@1` JSON.
// Built in the page from what the page already knows (own quest book, own chosen answers, own QA verdicts): nothing is
// written to disk or to the world until the player downloads it, and nothing of other people is in it. Editable: unverified.
// This file only hears the page and keeps what happens in order; everything that reads it (informe-episodios.ts and what
// it loads) arrives when there is something to report.
import type { MisionVista, FilaCatalogo, Dialogo } from "../../features/misiones/client.ts";
import type { Registro, Suceso } from "./informe-episodios.ts";
import { createStepHelp, type StepHelp } from "./step-help.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** `aventura` and `intento`: the attempt an answer belongs to; absent when the page cannot tell. */
export type Respuesta = { utc: string; persona: string; pregunta: string; respuesta: string; prueba?: string; veredicto?: string; aventura?: string; intento?: number };
/** A verdict as the server sent it; a test without one is simply not listed. */
export type Prueba = { id: string; veredicto: string };
export type Informe = {
  formato: "informe@1"; verificado: false; generado: string;
  aventuras: { id: string; titulo: string; estado: string; pasos_hechos: number; pasos: number; contadores?: Record<string, number | undefined>; puntos?: number; base?: number; filas?: { etiqueta: string; texto: string; valor: number; resta: number }[];
    intento?: number; visto_desde?: string; cerrado?: string; duracion_observada_s?: number; pasos_detalle?: { texto: string; hecho: boolean; hecho_utc?: string }[]; pasos_practicados?: number[] }[];
  respuestas: Respuesta[];
  pendientes: { aventura: string; paso: string }[];
  pruebas?: Prueba[];
  /** Adventures whose list of tests did not arrive: none of theirs is called «not done». */
  pruebas_sin_lista?: string[];
  /** Help the player asked for (never practice, following or being near). */
  ayuda?: { aventura: string; utc: string; hint?: StepHelp }[];
  /** Observed action completions, not rewards. Step indices start at zero, like StepHelp. */
  discoveries?: { id: string; title: string; attempt: number; step: number; utc: string; mode: "spontaneous" | "assisted" | "guided" }[];
};
type Libro = { libro(): readonly MisionVista[]; catalogo(): readonly FilaCatalogo[]; dialogo(): Dialogo | null; elegir(n: number): { ok: boolean }; alPrueba(fn: (prueba: string, veredicto: string) => void): unknown;
  bookComplete?(): boolean;
  alCambiar(fn: (que: string) => void): unknown; abandonar(mision: string): { ok: boolean }; adios?(): { ok: boolean }; practica?(): { mision: string; paso: number } | null };
export type InformeJugador = {
  /** Closed attempts of this visit, oldest first; each keeps its own report. */
  cerrados(): { clave: number; titulo: string; intento: number; estado: string }[];
  /** `clave`: one closed attempt; absent = the whole visit so far. */
  ver(clave?: number): void;
  descargar(clave?: number): void;
  /** The player asked to be shown the way for this adventure. */
  ayuda(mision: string, titulo: string): void;
  hints: ReturnType<typeof createStepHelp>;
};
/** The page's own player report, for the book (null until the page builds it). */
export const informeJugador: { actual: InformeJugador | null } = { actual: null };

/** Hear the book, the answers this page chooses and their QA verdicts, and return the download. */
export function crearInforme(misiones: Libro, avisar: (texto: string) => void = () => {}): { descargar(clave?: number): void } {
  let registro: Registro | null = null, carga: Promise<void> | null = null, adios = false;
  /** What happened while the reader was still on its way, in order. */
  const cola: Suceso[] = [];
  const cargar = (): Promise<void> => (carga ??= import("./informe-episodios.ts").then((m) => {
    registro = m.crearRegistro(misiones, avisar);
    for (const s of cola.splice(0)) registro.anotar(s);
  }, (e: unknown) => { carga = null; console.warn("report: the attempt tracker did not load; check the connection and try again", e); }));
  const anotar = (s: Suceso): void => {
    if (registro) return registro.anotar(s);
    cola.push(s);
    void cargar();
  };
  const hints = createStepHelp((id, title, hint) => anotar(["ayuda", id, title, new Date().toISOString(), hint]));
  misiones.alCambiar((que) => {
    if (que === "dialogo") return anotar(["dialogo", !!misiones.dialogo(), adios]);
    const libro = misiones.libro();
    if (que === "libro" && misiones.bookComplete?.()) hints.refresh(libro);
    // A copy while waiting: the book changes in place and a short attempt would be gone by the time it is read.
    if (que === "libro" && (registro || carga || libro.length)) anotar(["libro", registro ? libro : structuredClone(libro), misiones.practica?.() ?? null, new Date().toISOString()]);
  });
  const abandonar = misiones.abandonar.bind(misiones);
  misiones.abandonar = (id: string) => { const r = abandonar(id); if (r.ok) anotar(["abandono", id]); return r; };
  const despedir = misiones.adios?.bind(misiones);
  // Closing the box here is not the server's reply: a verdict may still be on its way.
  if (despedir) misiones.adios = () => { adios = true; try { return despedir(); } finally { adios = false; } };
  const elegir = misiones.elegir.bind(misiones);
  misiones.elegir = (n: number) => {
    const d = misiones.dialogo(), r = elegir(n);
    if (r.ok && d) anotar(["elegir", d, n, new Date().toISOString()]);
    return r;
  };
  misiones.alPrueba((prueba, veredicto) => anotar(["prueba", prueba, veredicto]));

  // Asked for by the player: a failed download is said. Events retry in silence.
  const con = (f: (r: Registro) => void): void => {
    void cargar().then(() => (registro ? f(registro) : avisar(tx("The report could not be loaded. Check the connection and try again.", "No se pudo cargar el informe. Revise la conexión y vuelva a intentarlo."))));
  };
  const descargar = (clave?: number): void => con((r) => r.descargar(clave));
  informeJugador.actual = { cerrados: () => registro?.cerrados() ?? [], ver: (clave) => con((r) => r.ver(clave)), descargar,
    hints, ayuda: (mision, titulo) => anotar(["ayuda", mision, titulo, new Date().toISOString()]) };
  return { descargar };
}
