// V13: the façade of the voice subtitles. The page's first load is capped (limits.json), and nobody needs the column until
// the «Subtítulos de voz» setting is on AND somebody audible talks: the real module (subtitulos.ts) is fetched then, once.
import type { Frase, OpcionesSubtitulos } from "./subtitulos.ts";

/** How long a written line of an AI is kept, heard or not: it covers synthesis after arrival plus the longest spoken caption (16 s). */
export const VIDA_FRASE_MS = 30_000;

type Real = ReturnType<typeof import("./subtitulos.ts").montarSubtitulos>;

export function montarSubtitulosPuerta(o: Omit<OpcionesSubtitulos, "frase">) {
  // The last written line of each AI: the only words the page has for a voice (people's voices are never transcribed).
  const frases = new Map<number, Frase & { llegada: number }>();
  const opciones: OpcionesSubtitulos = { ...o, frase: (e) => { const f = frases.get(e); return f && performance.now() - f.llegada <= VIDA_FRASE_MS ? f : null; } };
  let real: Real | null = null, cargando = false, lectoresPendientes = 0;
  const despues: (() => void)[] = []; // lectoresPendientes: the speaker's notice may arrive before the module does
  const cargar = (luego?: () => void): void => {
    if (luego) despues.push(luego);
    if (real || cargando) return;
    cargando = true;
    void import("./subtitulos.ts").then((m) => { real = m.montarSubtitulos(opciones); if (lectoresPendientes > 0) real.lectores(lectoresPendientes); for (const f of despues.splice(0)) f(); }, () => { cargando = false; }); // offline: the next voice tries again
  };
  return {
    /** voz.ts: this person is audible and talking now. The very first call only brings the module in; the next one (≤ 100 ms later) draws. */
    hablando(entidad: number, escenario: boolean): void { if (!o.activo()) return; if (real) real.hablando(entidad, escenario); else cargar(); },
    /** An AI wrote this line (main.ts only hands over AIs' lines). Kept until its voice is heard; on its own it shows nothing. */
    linea(entidad: number, texto: string): void { if (o.activo()) frases.set(entidad, { texto, llegada: performance.now(), anunciada: false }); },
    /** voz-ia.ts: the page's own voice started reading that AI's line. Called once per line, so it waits for the module. */
    sintetizada(entidad: number): void { if (!o.activo()) return; if (real) real.hablando(entidad, false); else cargar(() => real!.hablando(entidad, false)); },
    /** Gone or no longer heard: the line goes too, since the next entity may get the same number. */
    olvidar(entidad: number): void { frases.delete(entidad); real?.olvidar(entidad); },
    lectores(n: number): void { lectoresPendientes = n; if (real) real.lectores(n); else if (n > 0) { cargar(); } },
    cajas: (): ReturnType<Real["cajas"]> => real?.cajas() ?? [],
  };
}
