// enlace — a link that only opens outside the world (a new tab, after a click). ref = an https address whose host is on the
// world's list (videos.json `hosts`): a host not listed is refused, so an unknown site never gets a button in the world.
import type { Proveedor } from "./tipos.ts";

/** The host of an https address, lowercase, or "" (not https, a user name or password in it, or not a URL). */
export function hostDe(ref: string): string {
  try { const u = new URL(ref); return u.protocol === "https:" && !u.username && !u.password ? u.hostname.toLowerCase() : ""; } catch { return ""; }
}
/** Is `host` one of the listed hosts or a subdomain of one? */
export const enLista = (host: string, lista: readonly string[]): boolean => lista.some((d) => host === d || host.endsWith(`.${d}`));
export const enlace: Proveedor = {
  id: "enlace", modo: "fuera", hosts: [], necesitaPadre: false,
  validarRef: (ref, ctx) => {
    if (ref.length > 300) return "ref: la dirección es demasiado larga (más de 300 caracteres)";
    const h = hostDe(ref);
    if (!h) return `ref «${ref.slice(0, 30)}»: una dirección https completa, sin usuario ni contraseña`;
    return enLista(h, ctx.hosts) ? "" : `ref: ${h} no está en la lista de sitios de este mundo (videos.json «hosts»: ${ctx.hosts.join(", ") || "vacía"})`;
  },
  urlReproductor: (ref) => ref,
  urlPagina: (ref) => ref,
};
