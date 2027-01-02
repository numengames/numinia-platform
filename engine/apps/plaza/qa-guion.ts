// qa-guion (page side): which test a QA session is on and what the tester said of each. No DOM: voz-qa.ts draws it. The tests are the world's
// own (GET /qa/pruebas, packages/server/src/qa-guion.ts); every verdict leaves at once as the report `prueba` the server already keeps, and once
// more, with `nota`, when something is written about it (the last line of a test is the good one). What was answered survives a reload.
import { tx } from "../../packages/feature/src/idioma.ts";
import { nombreEstadoMicrofono, type EstadoMicrofono } from "./microfono-estado.ts";
import type { FaseVoz } from "../../packages/client/src/voz-qa.ts";

export type PruebaQA = { clave: string; bloque: string; nombre: string; hacer: string; fijate: string };
export const VEREDICTOS = ["pasa", "en_parte", "no_pasa"] as const;
export type Veredicto = (typeof VEREDICTOS)[number];
// Discovery is a distinct answer in the summary, reported as a failure with a reason on the existing wire.
export const RESPUESTAS = [...VEREDICTOS, "no_encuentro"] as const;
export type Respuesta = (typeof RESPUESTAS)[number];
export type Marca = { veredicto: Respuesta; nota?: string };
/** A report is one WebSocket frame of 1,000 bytes at most: 280 characters fit in any alphabet. */
export const NOTA_MAX = 280;
export const CLAVE_GUION = "numinia.qa.guion";

export function nombreVeredicto(v: Respuesta): string {
  if (v === "no_encuentro") return tx("Can't find it", "No lo encuentro");
  return v === "pasa" ? tx("Good", "Bien") : v === "en_parte" ? tx("Fair", "Regular") : tx("Bad", "Mal");
}

/** «Press [J] to open it» in pieces: a key goes between brackets and is drawn as a key cap. */
export function trozos(texto: string): { texto: string; tecla: boolean }[] {
  return texto.split(/(\[[^[\]\n]{1,12}\])/).filter(Boolean).map((p) => (/^\[[^[\]\n]{1,12}\]$/.test(p) ? { texto: p.slice(1, -1), tecla: true } : { texto: p, tecla: false }));
}

/** Is the tester's voice being kept right now? One short line, always on screen. What stops it is named in the page's own microphone words.
 * `alClic`: it has not started, and the next press will start it: said before it happens. */
export function textoGrabacion(fase: FaseVoz, causa: EstadoMicrofono, pagina: EstadoMicrofono, alClic = false): string {
  if (fase === "grabando") return pagina === "grabando" ? tx("Recording for QA and AI", "Grabando para QA e IA") : tx("Recording for the QA", "Grabando para la QA");
  if (alClic && (fase === "espera" || fase === "apagada")) return tx("Any press records", "Al tocar, se graba");
  if (fase === "pidiendo") return nombreEstadoMicrofono("pidiendo");
  if (pagina === "grabando") return nombreEstadoMicrofono(pagina); // a clip for an AI: it is recording, only not for the QA
  if (pagina === "abierto" || pagina === "oyendo") return tx("QA off · Voice on", "QA sin grabar · Voz abierta");
  if (pagina === "bloqueado") return nombreEstadoMicrofono(pagina);
  return fase === "sin-micro" ? nombreEstadoMicrofono(causa) : tx("Not recording", "No se graba");
}

/** What GET /qa/pruebas answered, or null when it is not a list of tests. */
export function leerPruebas(v: unknown): PruebaQA[] | null {
  const lista = (v as { pruebas?: unknown } | null)?.pruebas;
  if (!Array.isArray(lista)) return null;
  const t = (x: unknown): string => (typeof x === "string" ? x : "");
  return lista.filter((p) => p && typeof p.clave === "string" && typeof p.hacer === "string")
    .map((p) => ({ clave: p.clave, bloque: t(p.bloque), nombre: t(p.nombre), hacer: p.hacer, fijate: t(p.fijate) }));
}

export type OpcionesGuion = {
  leer(): string | null;
  escribir(t: string): void;
  informar(clave: string, veredicto: Veredicto, nota?: string): void;
  /** Past the last test: time for the summary. */
  alCompletar(): void;
  alCambiar(): void;
};

export function crearGuion(o: OpcionesGuion) {
  let pruebas: PruebaQA[] = [], i = 0, notando = false;
  const marcas: Record<string, Marca> = Object.create(null);
  let guardada = "", plegada: boolean | undefined, acabada = false, borrador = "";
  try {
    const g = JSON.parse(o.leer() ?? "{}") as { clave?: unknown; marcas?: Record<string, Marca>; plegada?: unknown; acabada?: unknown; borrador?: unknown };
    if (g.acabada !== true) {
      if (typeof g.plegada === "boolean") plegada = g.plegada;
      if (typeof g.clave === "string") guardada = g.clave;
      for (const [k, m] of Object.entries(g.marcas ?? {})) if (RESPUESTAS.includes(m?.veredicto)) marcas[k] = { veredicto: m.veredicto, ...(typeof m.nota === "string" ? { nota: m.nota.slice(0, NOTA_MAX) } : {}) };
      if (typeof g.borrador === "string" && marcas[guardada]) { borrador = g.borrador.slice(0, NOTA_MAX); notando = true; }
    }
  } catch { /* nothing kept, or not ours */ }
  const actual = (): PruebaQA | undefined => pruebas[i];
  const guardar = (): void => o.escribir(JSON.stringify({ clave: actual()?.clave ?? guardada, marcas, plegada, acabada, borrador: notando ? borrador : undefined }));
  const cambio = (): void => { guardar(); o.alCambiar(); };
  const informar = (clave: string, v: Respuesta, nota?: string): void => {
    if (v === "no_encuentro") o.informar(clave, "no_pasa", [nombreVeredicto(v), nota].filter(Boolean).join(": ").slice(0, NOTA_MAX));
    else o.informar(clave, v, nota);
  };
  const guardarNota = (): void => {
    const p = actual(), m = p && marcas[p.clave]; if (!p || !m || !notando) return;
    const nota = borrador.trim().slice(0, NOTA_MAX);
    if (nota !== (m.nota ?? "")) { marcas[p.clave] = { veredicto: m.veredicto, ...(nota ? { nota } : {}) }; informar(p.clave, m.veredicto, nota || undefined); }
    notando = false;
  };
  const avanzar = (): void => {
    notando = false;
    const ultima = i >= pruebas.length - 1;
    if (!ultima) i++;
    cambio();
    if (ultima) o.alCompletar();
  };
  return {
    get total() { return pruebas.length; }, get indice() { return i; }, get notando() { return notando; }, get plegada() { return plegada; },
    actual,
    marca: (clave = actual()?.clave ?? ""): Marca | undefined => marcas[clave],
    /** The list arrived (or came again in another language): the tester stays on the test they were on. */
    poner(lista: PruebaQA[]): void {
      const clave = actual()?.clave ?? guardada;
      pruebas = lista; i = Math.max(0, lista.findIndex((p) => p.clave === clave));
      if (clave && actual()?.clave !== clave) { notando = false; plegada = false; }
      o.alCambiar();
    },
    /** Only the person answers. A detected action never supplies a verdict. */
    marcar(v: Respuesta): void {
      const p = actual(); if (!p || acabada) return;
      const nota = v === "pasa" ? undefined : marcas[p.clave]?.nota;
      marcas[p.clave] = { veredicto: v, ...(nota ? { nota } : {}) };
      informar(p.clave, v, nota);
      if (v === "pasa") avanzar(); else { if (!notando) borrador = nota ?? ""; notando = true; cambio(); }
    },
    get borrador() { return borrador; },
    escribirNota(t: string): void { if (notando) { borrador = t.slice(0, NOTA_MAX); guardar(); } },
    anotar(texto: string): void { if (notando) { borrador = texto; guardarNota(); avanzar(); } },
    dejarNota(): void { if (notando) { guardarNota(); cambio(); } },
    anterior(): void { if (i > 0) { guardarNota(); i--; cambio(); } },
    saltar(): void { if (pruebas.length) { guardarNota(); avanzar(); } },
    /** The same test answered to a character of the world: that report already left, here it is only shown. */
    contestada(clave: string, v: Veredicto): void {
      if (acabada || !pruebas.some((p) => p.clave === clave)) return;
      marcas[clave] = { veredicto: v };
      if (actual()?.clave === clave) avanzar(); else cambio();
    },
    /** Back from the summary: to the first test without an answer. */
    seguir(): void { const k = pruebas.findIndex((p) => !marcas[p.clave]); if (k >= 0) i = k; notando = false; cambio(); },
    plegar(v: boolean): void { plegada = v; cambio(); },
    acabar(): void { acabada = true; cambio(); },
    informe(): string {
      const r = this.resumen();
      const lineas = pruebas.map((p, n) => {
        const m = marcas[p.clave];
        return `${n + 1}. ${p.bloque} · ${p.nombre || p.hacer} — ${m ? nombreVeredicto(m.veredicto) : tx("Not answered", "Sin contestar")}${m?.nota ? `: ${m.nota}` : ""}`;
      });
      return [`QA · ${new Date().toISOString()}`, ...RESPUESTAS.map(v => `${nombreVeredicto(v)}: ${r[v]}`), `${tx("Not answered", "Sin contestar")}: ${r.sin}`, "", ...lineas].join("\n");
    },
    resumen() {
      const de = (v: Respuesta): number => pruebas.filter((p) => marcas[p.clave]?.veredicto === v).length;
      const cuenta = { pasa: de("pasa"), en_parte: de("en_parte"), no_pasa: de("no_pasa"), no_encuentro: de("no_encuentro") };
      return { ...cuenta, sin: pruebas.length - cuenta.pasa - cuenta.en_parte - cuenta.no_pasa - cuenta.no_encuentro,
        pegas: pruebas.flatMap((p) => { const m = marcas[p.clave]; return m && m.veredicto !== "pasa" ? [{ prueba: p, marca: m }] : []; }) };
    },
  };
}
