// The tests a world declares, read from its own adventure files. The engine brings none: MOTOR_QA=1 only measures and keeps
// reports. A test is a dialogue option with `qa.prueba` (pnj@1 / cosa@1); the adventure that option advances (`accion`
// avanzar_paso) is a test adventure, and its step ids are test keys. No such option in the world = an empty list.
type Fichero = { fichero: string; texto: string };

export type ListaQA = {
  /** Every key some dialogue option gives a verdict for. */
  claves: readonly string[];
  /** The test adventure a step belongs to. */
  misionDe: (clave: string) => string | undefined;
  /** The step ids of a test adventure, in order; [] for any other adventure. */
  pasosDe: (mision: string) => readonly string[];
  /** A step's short name: the words of its text before the colon. */
  nombreDe: (clave: string) => string | undefined;
  tituloDe: (mision: string) => string | undefined;
};

/** One test as the page's QA card shows it: every word is the world's own. */
export type PruebaGuiada = {
  clave: string;
  /** The title of the adventure it belongs to. */
  bloque: string;
  /** The step's text before its colon ("" when it has none) and after it. «[J]» in a text is a key. */
  nombre: string;
  hacer: string;
  /** The step's `pista`: what to look at ("" when it has none). */
  fijate: string;
};
/** What GET /qa/pruebas answers, at most. */
export const PRUEBAS_GUIADAS_MAX = 100;

/** The tests of a world in the order a tester does them: an adventure comes after the ones it asks for (`requisitos.misiones`),
 *  the rest in file order. Only steps with a verdict of their own: a step nobody can judge is not a test. */
export function pruebasGuiadas(lector: (carpeta: string) => Fichero[]): PruebaGuiada[] {
  const lista = listaDePruebas(lector), misiones = new Map<string, Record<string, unknown>>();
  for (const m of leidos(lector("misiones"))) if (typeof m.id === "string" && lista.pasosDe(m.id).length) misiones.set(m.id, m);
  const orden: string[] = [], vistas = new Set<string>();
  const poner = (id: string): void => {
    const m = misiones.get(id);
    if (!m || vistas.has(id)) return; // `vistas` also stops two adventures that ask for each other
    vistas.add(id);
    const antes = objeto(m.requisitos).misiones;
    if (Array.isArray(antes)) for (const a of antes) if (typeof a === "string") poner(a);
    orden.push(id);
  };
  for (const id of misiones.keys()) poner(id);
  const claves = new Set(lista.claves), salida: PruebaGuiada[] = [];
  for (const id of orden) {
    for (const p of (misiones.get(id)!.pasos as unknown[]).map(objeto)) {
      if (typeof p.id !== "string" || typeof p.texto !== "string" || !claves.has(p.id)) continue;
      const corte = p.texto.indexOf(":");
      salida.push({ clave: p.id, bloque: lista.tituloDe(id) ?? "", nombre: corte > 0 ? p.texto.slice(0, corte).trim() : "", hacer: frase(p.texto.slice(corte > 0 ? corte + 1 : 0)), fijate: typeof p.pista === "string" ? p.pista.trim() : "" });
    }
  }
  return salida.slice(0, PRUEBAS_GUIADAS_MAX);
}

/** What follows a colon starts in lower case; alone on the card it is a sentence. */
const frase = (t: string): string => { const s = t.trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? v as Record<string, unknown> : {});
/** A file that does not parse says nothing here: the quest part already logs why it refuses it. */
const leidos = (ficheros: Fichero[]): Record<string, unknown>[] => ficheros.map((f) => { try { return objeto(JSON.parse(f.texto)); } catch { return {}; } });

export function listaDePruebas(lector: (carpeta: string) => Fichero[]): ListaQA {
  const claves = new Set<string>(), conVeredicto = new Set<string>();
  for (const quien of [...leidos(lector("pnj")), ...leidos(lector("cosas"))]) {
    for (const nodo of Object.values(objeto(objeto(quien.dialogo).nodos))) {
      const opciones = objeto(nodo).opciones;
      for (const op of Array.isArray(opciones) ? opciones.map(objeto) : []) {
        const prueba = objeto(op.qa).prueba, accion = objeto(op.accion);
        if (typeof prueba !== "string") continue;
        claves.add(prueba);
        if (accion.tipo === "avanzar_paso" && typeof accion.mision === "string") conVeredicto.add(accion.mision);
      }
    }
  }
  const pasos = new Map<string, string[]>(), titulos = new Map<string, string>(), de = new Map<string, string>(), nombres = new Map<string, string>();
  for (const m of leidos(lector("misiones"))) {
    if (typeof m.id !== "string" || !conVeredicto.has(m.id)) continue;
    if (typeof m.titulo === "string") titulos.set(m.id, m.titulo);
    const suyos: string[] = [];
    for (const p of Array.isArray(m.pasos) ? m.pasos.map(objeto) : []) {
      if (typeof p.id !== "string") continue;
      suyos.push(p.id);
      de.set(p.id, m.id);
      if (typeof p.texto === "string") nombres.set(p.id, p.texto.split(":")[0]!);
    }
    pasos.set(m.id, suyos);
  }
  return { claves: [...claves], misionDe: (c) => de.get(c), pasosDe: (m) => pasos.get(m) ?? [], nombreDe: (c) => nombres.get(c), tituloDe: (m) => titulos.get(m) };
}
