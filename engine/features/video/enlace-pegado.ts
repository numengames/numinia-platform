// What a person pastes as «the link of the video», turned into a provider and its reference. The server calls it; every
// reference still goes through the provider's own `validarRef`.
import { proveedor } from "./proveedores/index.ts";

/** A pasted link → { proveedor, ref }, or null when no provider takes it. A bare «youtu.be/…» gets https. Pure. */
export function leerEnlace(texto: string, hosts: readonly string[]): { proveedor: string; ref: string } | null {
  const t = texto.trim();
  if (!t) return null;
  const vale = (id: string, ref: string) => (proveedor(id)!.validarRef(ref, { hosts }) === "" ? { proveedor: id, ref } : null);
  const propio = /\/a\/([0-9a-f]{64}\.(?:mp4|webm))$/.exec(t) ?? /^([0-9a-f]{64}\.(?:mp4|webm))$/.exec(t);
  if (propio) return vale("local", propio[1]);
  let u: URL;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, ""), partes = u.pathname.split("/").filter(Boolean);
  if (host === "youtu.be") return vale("youtube", partes[0] ?? "");
  if (host === "youtube.com" || host === "youtube-nocookie.com") return vale("youtube", u.searchParams.get("v") ?? (/^(embed|shorts|live|v)$/.test(partes[0] ?? "") ? partes[1] ?? "" : ""));
  if (host === "twitch.tv" && partes.length === 1) return vale("twitch", partes[0]);
  if (host === "player.twitch.tv") return vale("twitch", u.searchParams.get("channel") ?? "");
  return vale("enlace", u.href);
}
