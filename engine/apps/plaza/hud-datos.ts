// The statistics block (#hud), written as text: a name, a backend or a number can never become markup.

/** A piece of a line: plain text, or text in bold. */
export type Trozo = string | { b: string };

/** One `.linea` block per line; the last one is the detail that narrow and touch screens hide. */
export function pintarDatos(hud: HTMLElement, lineas: Trozo[][]): void {
  const doc = hud.ownerDocument;
  hud.replaceChildren(...lineas.map((trozos, i) => {
    const d = doc.createElement("div");
    d.className = i === lineas.length - 1 ? "linea detalle" : "linea";
    d.append(...trozos.map((t) => { if (typeof t === "string") return t; const b = doc.createElement("b"); b.textContent = t.b; return b; }));
    return d;
  }));
}
