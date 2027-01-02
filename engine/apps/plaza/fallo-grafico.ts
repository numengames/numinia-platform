// The way out of a lost graphics device (WebGPU or WebGL2 context). First time: the same address with `webgl2` added, and nothing
// else changed (every other parameter and the path stay; the hash is dropped because the one-time pass is already out of the address
// bar by then). An address that already asks for WebGL2 is offered a plain reload. Pure: main.ts navigates, once, on a click, and
// nothing reloads by itself, so a device that always loses its graphics cannot loop.
export function direccionWebgl2(href: string): string | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (u.searchParams.has("webgl2")) return null;
  u.searchParams.set("webgl2", "1");
  u.hash = "";
  return u.href;
}

/** What the notice offers for this address: another drawing mode, or (already in it) loading the world again. */
export function salidaGrafica(href: string): { causa: "grafico"; destino: string } | { causa: "grafico-recarga"; destino: null } {
  const destino = direccionWebgl2(href);
  return destino === null ? { causa: "grafico-recarga", destino } : { causa: "grafico", destino };
}
