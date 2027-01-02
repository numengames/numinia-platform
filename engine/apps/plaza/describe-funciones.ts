// What each piece says it does, asked for on demand.
//
// The words of the features' declarations (the piece, each verb and event, its shared state and its store) are not in the first load:
// the page build leaves «·» where they were and keeps them in their own chunk (tools/describe-diferido.mjs). The Book of know-how and
// the agents read the server's catalog, which carries every word; this is for whoever asks the page itself (a console, an agent
// reading `__numinia.describirFuncion("gestos")`, a settings group). The chunk is fetched the first time, once.
export type TextosDeFuncion = { describe: string; state?: string; store?: string; intents: Record<string, string>; events: Record<string, string> };
type Todos = Record<string, TextosDeFuncion>;

export type CargadorDescribe = () => Promise<Todos>;
const DEL_PAQUETE: CargadorDescribe = () => import("virtual:describe-funciones").then((m) => m.default);

/** A reader of the words: `cargar` brings the chunk (once, even if two ask at the same time). A failed fetch is forgotten, so the next ask tries again. */
export function lectorDeDescribe(cargar: CargadorDescribe = DEL_PAQUETE) {
  let espera: Promise<Todos> | null = null;
  const todos = (): Promise<Todos> => (espera ??= cargar().catch((e) => { espera = null; throw e; }));
  return {
    /** The words of one piece (its feature id), or null when the page has no such piece. */
    async de(id: string): Promise<TextosDeFuncion | null> { return (await todos())[id] ?? null; },
    /** The ids of every piece with words. */
    async ids(): Promise<string[]> { return Object.keys(await todos()).sort(); },
  };
}

/** The page's own reader: `de(id)` and `ids()`, both promises. */
export const describirFuncion = lectorDeDescribe();
