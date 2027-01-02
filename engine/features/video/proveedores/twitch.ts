// twitch — a live channel's embedded player. The provider requires the host of the page that embeds it (`parent`): the server
// cannot know it, so the page appends its own hostname (see `conPadre`) to the address the server answered, and nothing else.
// Created only after a click; not drawn inside VR (poster + open outside). ref = the channel name.
import type { Proveedor } from "./tipos.ts";

export const REF_TWITCH = /^[A-Za-z0-9_]{4,25}$/;
export const HOST_PADRE = /^(\[::1\]|[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*)$/;
export const twitch: Proveedor = {
  id: "twitch", modo: "panel", hosts: ["player.twitch.tv", "www.twitch.tv"], necesitaPadre: true,
  validarRef: (ref) => REF_TWITCH.test(ref) ? "" : `ref «${ref.slice(0, 20)}»: el nombre de un canal, de 4 a 25 letras, cifras o «_»`,
  urlReproductor: (ref) => `https://player.twitch.tv/?channel=${ref.toLowerCase()}&autoplay=false`,
  urlPagina: (ref) => `https://www.twitch.tv/${ref.toLowerCase()}`,
};
/** The player's address with the page's host added (`parent`). "" = that host is not a plain hostname (nothing is loaded). Pure. */
export function conPadre(url: string, host: string): string {
  const h = String(host ?? "").toLowerCase();
  return HOST_PADRE.test(h) ? `${url}&parent=${encodeURIComponent(h.replace(/^\[|\]$/g, ""))}` : "";
}
