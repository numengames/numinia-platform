/**
 * The ONE function that turns a community's long text into the short sentence the Carta V1 can hold, on both
 * faces, for the cards the server draws and the ones the browser clones. The limits are the deck's agreed
 * editorial maxima (work/notas/libro-misiones/componentes/serie.py, «Máximos editoriales · palabras / caracteres
 * con espacios»): description 26 words / 145 characters (front); note 9 words / 52 characters (back).
 * The first limit reached rules. The text is edited, never shrunk: one short sentence that makes sense on its own,
 * cut only between words, no ellipsis. The original stays wherever the community is read in full (page, sheet, search).
 */

export interface FraseLimite {
  readonly palabras: number;
  readonly caracteres: number;
}

/** Front: the description of the card. */
export const LIMITE_RESUMEN: FraseLimite = { palabras: 26, caracteres: 145 };
/** Back: the note (the sentence) of the card. */
export const LIMITE_FRASE: FraseLimite = { palabras: 9, caracteres: 52 };

/** Words a sentence cannot end on: a cut there would leave it open. */
const COLGANTES = new Set(
  (
    'a al ante bajo con contra de del desde durante e en entre hacia hasta mediante ni o para por que según segun sin sobre tras u y ' +
    'el la lo los las un una unos unas su sus se es son y como cuyo cuya donde cuando más mas muy ' +
    'a an and as at by for from in of on or the to with that which who whose is are its their his her this these'
  ).split(' '),
);

/** A comma closes a clause only before one of these (a relative, a purpose, an addition): not inside a list. */
const LIGAS = new Set(
  (
    'que con donde para y e pero aunque cuando sin por desde en según segun como cuyo cuya cuyos cuyas más mas además ademas y también tambien ' +
    'which who whose where with and but for from in as so while'
  ).split(' '),
);

/** The word after a comma starts a clause of its own: a connector, or a participle («llevada por…», «fundada en…»). */
const ligaduras = (w: string): boolean => {
  const x = w.toLowerCase().replace(/[^\p{L}]/gu, '');
  return LIGAS.has(x) || /(ad|id)[oa]s?$/u.test(x);
};

const palabras = (s: string): string[] => s.split(' ').filter((w) => w !== '');
const cabe = (s: string, l: FraseLimite): boolean => palabras(s).length <= l.palabras && s.length <= l.caracteres;

const limpiarFinal = (s: string): string => {
  let w = palabras(s.replace(/[\s,;:·–—-]+$/u, ''));
  while (w.length > 1) {
    const ultima = (w[w.length - 1] ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (!COLGANTES.has(ultima) && !/[(«“"—–-]$/u.test(w[w.length - 1] ?? '')) break;
    w = w.slice(0, -1);
    w = palabras(w.join(' ').replace(/[\s,;:·–—-]+$/u, ''));
  }
  return w.join(' ');
};

/** The short sentence of `texto` within `limite`: the first sentence if it fits, else its longest clean opening clause. */
export function fraseBreve(texto: string, limite: FraseLimite): string {
  const todo = texto.replace(/\s+/g, ' ').trim();
  if (todo === '') return '';
  const primera = todo.split(/(?<=[.!?])\s+(?=[\p{Lu}¿¡«"“(\d])/u)[0] ?? todo;
  if (cabe(primera, limite)) return primera;
  // Too long: the longest opening that ends at a clause boundary (comma, semicolon, colon, dash) and is a sentence of its own.
  const todos = [...primera.matchAll(/([,;:])\s+(\S+)|\s[—–-]\s|[—–]/gu)];
  // Clean clauses first (before a connector or a participle, or at a colon, semicolon or dash); then any comma.
  const niveles = [todos.filter((m) => m[1] !== ',' || ligaduras(m[2] ?? '')), todos];
  for (const nivel of niveles) {
    for (let i = nivel.length - 1; i >= 0; i--) {
      const apertura = limpiarFinal(primera.slice(0, nivel[i]?.index ?? 0));
      if (palabras(apertura).length >= 3 && cabe(`${apertura}.`, limite)) return `${apertura}.`;
    }
  }
  // No clause fits: the longest run of whole words that does.
  const w = palabras(primera);
  while (w.length > 1 && !cabe(`${w.join(' ')}.`, limite)) w.pop();
  return `${limpiarFinal(w.join(' '))}.`;
}

export const resumenBreve = (texto: string): string => fraseBreve(texto, LIMITE_RESUMEN);
export const notaBreve = (texto: string): string => fraseBreve(texto, LIMITE_FRASE);

/** True when `texto` already is a note within the back's limit (so it can stay as it is). */
export const fitsNote = (texto: string): boolean => cabe(texto.replace(/\s+/g, ' ').trim(), LIMITE_FRASE);
