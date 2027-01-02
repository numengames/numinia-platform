// inventario — the action bar's layout (v8), pure: what a person put in the slots of their bar. No network, no DOM, no clock.
// Two rows of ten slots (the page draws five per row on a phone). A slot holds nothing, an ACTION id (what a feature registered: «bailar»,
// «impulso»…) or a Bag OBJECT id (`o<n>`: a weapon or a relic, used with the same «Carry» / «Put away» the Bag has). On the wire and in the
// store the layout is ONE text: the twenty slots joined by `|`, row one first, each `a:<action id>`, `o:<object id>` or empty. The server
// keeps it per person (a guest id, so it survives a reload and another device); the page never invents what the server does not know.
export const FILAS = 2;
export const HUECOS_POR_FILA = 10;
export const TOTAL = FILAS * HUECOS_POR_FILA;
/** Bytes of the joined text (20 entries of up to 23 bytes, plus the bars; the schema caps text at 512): the wire field's cap. */
export const BARRA_MAX = 512;
export type CargaBarra = { tipo: "accion" | "objeto"; id: string };
export type Barra = { huecos: string[]; segunda: boolean };

const ACCION = /^[A-Za-z0-9_-]{1,20}$/, OBJETO = /^o\d{1,9}$/;
/** One entry as written (`a:bailar`, `o:o3`, or empty = no entry); anything else is not an entry. */
export const entradaValida = (e: unknown): e is string => typeof e === "string" && (e === "" || (e.startsWith("a:") && ACCION.test(e.slice(2))) || (e.startsWith("o:") && OBJETO.test(e.slice(2))));
export const entradaDe = (c: CargaBarra): string => (c.tipo === "accion" ? `a:${c.id}` : `o:${c.id}`);
export const cargaDe = (e: string): CargaBarra | null => (e.startsWith("a:") ? { tipo: "accion", id: e.slice(2) } : e.startsWith("o:") ? { tipo: "objeto", id: e.slice(2) } : null);
/** The index of a slot in the flat list of twenty (null when the row or slot does not exist). */
export const indice = (fila: number, hueco: number): number | null => (Number.isInteger(fila) && Number.isInteger(hueco) && fila >= 0 && fila < FILAS && hueco >= 0 && hueco < HUECOS_POR_FILA ? fila * HUECOS_POR_FILA + hueco : null);

export const barraVacia = (): Barra => ({ huecos: Array.from({ length: TOTAL }, () => ""), segunda: false });
/** The wire text → twenty entries. A wrong entry becomes an empty slot (never a throw), a repeated one is kept once (the first), missing slots are empty. */
export function leerHuecos(texto: unknown): string[] {
  const partes = typeof texto === "string" ? texto.split("|") : [], vistos = new Set<string>();
  return Array.from({ length: TOTAL }, (_, i) => { const e = partes[i] ?? ""; if (!entradaValida(e) || (e !== "" && vistos.has(e))) return ""; if (e) vistos.add(e); return e; });
}
/** The twenty entries → the wire text, with the empty tail trimmed (`a:bailar||a:impulso`). */
export function escribirHuecos(huecos: readonly string[]): string {
  const h = [...huecos]; while (h.length && !h[h.length - 1]) h.pop();
  return h.join("|");
}
/** What the store keeps and `leerBarra` reads back: anything odd is an empty bar. */
export function leerBarra(raw: unknown): Barra | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  return { huecos: leerHuecos(o.huecos), segunda: o.segunda === true };
}
/** Put `carga` in a slot (null = empty it). The same thing is never in two slots: it moves. Returns a new Barra, or null when the slot does not exist. */
export function poner(b: Barra, fila: number, hueco: number, carga: CargaBarra | null): Barra | null {
  const i = indice(fila, hueco); if (i === null) return null;
  const e = carga ? entradaDe(carga) : "";
  if (carga && !entradaValida(e)) return null;
  const huecos = b.huecos.map((x, j) => (e && x === e ? "" : x)); // it leaves the slot it was in
  huecos[i] = e;
  return { huecos, segunda: b.segunda };
}
/** Swap two slots. */
export function cambiar(b: Barra, f0: number, h0: number, f1: number, h1: number): Barra | null {
  const i = indice(f0, h0), j = indice(f1, h1); if (i === null || j === null) return null;
  const huecos = [...b.huecos]; [huecos[i], huecos[j]] = [huecos[j], huecos[i]];
  return { huecos, segunda: b.segunda };
}
/** The slot number a person reads: 1…9, 0 for the tenth (row one); the second row is written «Shift+1». */
export const numeroDe = (hueco: number): string => String((hueco + 1) % 10);
/** Digit key → slot (0-based) or -1: «1» is the first, «0» the tenth. */
export const huecoDeTecla = (code: string): number => { const m = /^Digit(\d)$/.exec(code); return m ? (Number(m[1]) + 9) % 10 : -1; };
