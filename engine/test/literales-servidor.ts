// A small scanner for test/textos-servidor.test.ts: the string literals of a source file, interpolations written {0}, {1}…
// Comments, regular expressions and the arguments of log calls are left out.
export type Literal = { linea: number; texto: string };

export function literales(fuente: string): Literal[] {
  const salida: Literal[] = [];
  let i = 0, linea = 1, antes = "";
  const escape = (): string => { const c = fuente[++i]!; i++; return c === "n" ? "\n" : c === "u" ? String.fromCharCode(parseInt(fuente.slice(i, (i += 4)), 16)) : c; };
  const esLog = (desde: number): boolean => /(\blog|console\.\w+)\(\s*$/.test(fuente.slice(Math.max(0, desde - 30), desde));
  const cadena = (q: string): void => {
    const desde = i, l = linea; let t = "", n = 0; i++;
    while (i < fuente.length && fuente[i] !== q) {
      if (fuente[i] === "\\") t += escape();
      else if (q === "`" && fuente.startsWith("${", i)) { i += 2; codigo("}"); i++; t += `{${n++}}`; }
      else { if (fuente[i] === "\n") linea++; t += fuente[i++]; }
    }
    i++;
    if (!esLog(desde)) salida.push({ linea: l, texto: t });
  };
  const codigo = (fin: string): void => {
    let nivel = 0;
    while (i < fuente.length) {
      const c = fuente[i]!;
      if (c === fin && nivel === 0) return;
      if (c === "\n") { linea++; i++; continue; }
      if (fuente.startsWith("//", i)) { while (i < fuente.length && fuente[i] !== "\n") i++; continue; }
      if (fuente.startsWith("/*", i)) { const f = fuente.indexOf("*/", i + 2) + 2; linea += fuente.slice(i, f).split("\n").length - 1; i = f; continue; }
      if (c === "\"" || c === "'" || c === "`") { cadena(c); antes = "a"; continue; }
      if (c === "/" && /^$|[(,=:!&|?{};[>+]|return/.test(antes)) { // a regular expression
        i++; let clase = false;
        while (i < fuente.length && (clase || fuente[i] !== "/") && fuente[i] !== "\n") { if (fuente[i] === "\\") i++; else if (fuente[i] === "[") clase = true; else if (fuente[i] === "]") clase = false; i++; }
        i++; antes = "a"; continue;
      }
      if (c === "{") nivel++; else if (c === "}") nivel--;
      if (!/\s/.test(c)) antes = /[A-Za-z]/.test(c) ? (fuente.startsWith("return", i - 5) ? "return" : "a") : c;
      i++;
    }
  };
  codigo("\0");
  return salida;
}

const PALABRAS = /[áéíóúñ¿¡«»]|(^|[^\w/.-])(no|el|la|los|las|de|del|que|un|una|con|para|por|sin|es|está|se|ya|su|este|esta|mundo|solo|hay|al|y|pase|falta|demasiad[oa]s|rol|roles|billete|fichero|dueño|texto|lista|objeto|número|entero)($|[^\w/.-])/i;
export const pareceCastellano = (t: string): boolean => / /.test(t) && PALABRAS.test(t) && !t.startsWith("[");
