// youtube — the privacy-enhanced embed (no cookie host). The page creates the player only after a click, so no request goes to
// the provider before. Not drawn inside VR (a frame of another site cannot be a texture): there the screen shows its poster and
// «open outside». ref = the 11-character video id.
import type { Proveedor } from "./tipos.ts";

export const REF_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;
export const youtube: Proveedor = {
  id: "youtube", modo: "panel", hosts: ["www.youtube-nocookie.com", "www.youtube.com"], necesitaPadre: false,
  validarRef: (ref) => REF_YOUTUBE.test(ref) ? "" : `ref «${ref.slice(0, 20)}»: el id de un vídeo, 11 letras, cifras, «-» o «_» (lo que va tras v= en la dirección)`,
  urlReproductor: (ref) => `https://www.youtube-nocookie.com/embed/${ref}?rel=0&playsinline=1`,
  urlPagina: (ref) => `https://www.youtube.com/watch?v=${ref}`,
};
