// local — a video file of the world itself: `<sha256>.mp4` or `<sha256>.webm`, in the world's uploaded files (datos/activos/),
// served by the world's server with byte ranges (GET /a/<sha>.<ext>), same origin: the page can use it as a <video> texture,
// also inside VR. It travels in the world's zip with the other uploads (file cap: net/ficheros.ts TOPES_MB for uploads through
// the page; the zip takes up to 64 MB per file, mundo-zip.ts TOPES.porFichero).
import type { Proveedor } from "./tipos.ts";

export const REF_LOCAL = /^([0-9a-f]{64})\.(mp4|webm)$/;
export const local: Proveedor = {
  id: "local", modo: "textura", hosts: [], necesitaPadre: false,
  validarRef: (ref) => REF_LOCAL.test(ref) ? "" : `ref «${ref.slice(0, 20)}»: el nombre de un fichero de vídeo del mundo, "<sha256>.mp4" o "<sha256>.webm" (64 cifras hexadecimales; se calcula con sha256sum y se guarda en datos/activos/)`,
  urlReproductor: (ref) => `/a/${ref}`,
  urlPagina: (ref) => `/a/${ref}`,
};
