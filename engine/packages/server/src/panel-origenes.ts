// panel-origenes: the ONE place that says which browser origins the owner's panel may call from (CORS of the four management
// doors: /agentes, /habitantes, /funciones and /apps). MOTOR_PANEL_ORIGENES = comma list; unset or empty = numinia.com's.
// A list REPLACES the default, it does not add to it. An origin gives no permission: every door still asks for its pass or code.
// Exact text only: each entry must be what a browser sends in `Origin`, and anything else stops the start with what to write.

/** The panel's origin when nothing is configured. */
export const ORIGEN_PANEL = "https://numinia.com";

export type OrigenesPanel = readonly string[];
export type LecturaOrigenes = { ok: true; origenes: OrigenesPanel } | { ok: false; error: string };

export function leerOrigenesPanel(valor: string | undefined): LecturaOrigenes {
  if (valor === undefined || valor.trim() === "") return { ok: true, origenes: [ORIGEN_PANEL] };
  const no = (que: string): LecturaOrigenes => ({ ok: false, error: `MOTOR_PANEL_ORIGENES: ${que}` });
  const dichos = valor.split(",").map((s) => s.trim()).filter(Boolean);
  if (dichos.length === 0) return no(`no nombra ninguna dirección: escribe, por ejemplo, ${ORIGEN_PANEL}, o quita la variable`);
  for (const d of dichos) {
    if (d.includes("*")) return no("no se admiten comodines (*): escribe cada dirección entera, separadas por comas");
    if (d === "null") return no("«null» no es una dirección: quítalo de la lista");
    const url = URL.canParse(d) ? new URL(d) : null;
    if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) return no("cada entrada debe ser una dirección como https://panel.ejemplo.org (o https://panel.ejemplo.org:8443)");
    if (url.protocol === "http:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") return no(`«${url.host}» necesita https: http solo vale con localhost y 127.0.0.1`);
    // the message never repeats what was written: it may carry a user and a password
    if (url.origin !== d) return no(`una entrada no está como la manda el navegador (sin usuario, ruta, barra final, «?» ni «#», en minúsculas y sin el puerto por defecto): escribe ${url.origin}`);
  }
  return { ok: true, origenes: dichos };
}

/** Writes `access-control-allow-origin` = the caller's own origin when it is on the list (never the list, never `*`); true = it did. */
export function permitirPanel(cabeceras: Record<string, string>, origenes: OrigenesPanel, origen: string | undefined): boolean {
  if (origen === undefined || !origenes.includes(origen)) return false;
  cabeceras["access-control-allow-origin"] = origen;
  return true;
}
