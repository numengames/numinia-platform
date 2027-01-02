// A video provider: one file each in this folder, listed in index.ts. A provider knows how to check a reference, which hosts it
// may talk to, and how to turn the reference into the address the page plays or opens. The SERVER calls it (a page never
// invents an address); the page only draws what the server answers.
//   modo "textura": a same-origin file the page plays as a <video> on a WebGL plane (works inside VR too).
//   modo "panel":   another site's player in a DOM panel over the page (created only after a click; not drawn inside VR).
//   modo "fuera":   only a link that opens outside the world.
export type Modo = "textura" | "panel" | "fuera";
export type ContextoRef = { /** the world's own list of hosts a link may point to (videos.json `hosts`) */ hosts: readonly string[] };
export type Proveedor = {
  id: string;
  modo: Modo;
  /** Hosts this provider talks to (informative: CSP / privacy text). Empty = the world's own server. */
  hosts: readonly string[];
  /** Does the player need to be told the page's host (`parent`)? The page adds it to the address, never anything else. */
  necesitaPadre: boolean;
  /** "" = valid; otherwise what is wrong and how to fix it (Spanish, shown to whoever writes videos.json). */
  validarRef(ref: string, ctx: ContextoRef): string;
  /** The address the player loads (local: a path of the world's server). Only called with a ref that passed `validarRef`. */
  urlReproductor(ref: string): string;
  /** The address that opens outside the world. */
  urlPagina(ref: string): string;
};
