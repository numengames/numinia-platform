// Visible words and automatic speech share a single cut. Keep the original punctuation and spacing in the rest.
const frase = /[.!?…]+[»”")’]*(?=\s|$)|\n+/gu;
const clave = (s: string): string => (s.normalize().toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join(" ") || s.trim();

export function yaDicho(summary: string, line: string): boolean {
  return ` ${clave(line)} `.includes(` ${clave(summary)} `);
}

function* frases(text: string) {
  let start = 0;
  for (const m of text.matchAll(frase)) {
    const end = m.index + m[0].length;
    yield text.slice(start, end);
    start = end;
  }
  if (start < text.length) yield text.slice(start);
}

/** A summary may repeat just the first sentence. Discard only complete repeats, never the new part. */
export function sinEcos(text: string, said = ""): string {
  const seen = new Set(Array.from(frases(said), clave));
  if (said.trim()) seen.add(clave(said));
  let out = "";
  for (const part of frases(text)) {
    const key = clave(part);
    if (!seen.has(key) || !key) out += part;
    seen.add(key);
  }
  return out.trim();
}

/** Prefer whole sentences, then whole words. Even one long unbroken token cannot fill the card. */
export function partir(line: string, max: number, one = false): [string, string] {
  let cut = 0;
  for (const m of line.matchAll(frase)) {
    const end = m.index + m[0].length;
    if (end > max) break;
    cut = end;
    if (one) break;
  }
  if (line.length <= max && (!one || !cut)) return [line, ""];
  if (!cut) {
    const part = line.slice(0, max);
    cut = part.search(/\s+\S*$/u);
    if (cut < 1) cut = /[\uD800-\uDBFF]$/.test(part) ? max - 1 : max;
  }
  return [line.slice(0, cut).trimEnd(), line.slice(cut).trimStart()];
}

export function palabras(d: { texto: string; oferta?: { titulo: string; resumen: string } }, juez: boolean): [string, string] {
  const o = d.oferta;
  const line = sinEcos(d.texto, o?.titulo) || (o ? sinEcos(o.resumen, o.titulo) : "");
  return partir(line, o ? 110 : juez ? Infinity : 260, !!o);
}
