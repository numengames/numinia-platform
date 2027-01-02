// What the page says when the first entry fails: the server cannot be reached, or the world never arrives. Two real buttons
// (Retry, Leave) in a live alert (role=alert), above the loading screen. main.ts imports it statically: it is in the start bundle, so it can still show when the network is gone.
// Retry reloads the page: the connection, the session and the 3D view are built once at start-up, and the chosen language is kept
// (localStorage) with the address. Leave closes the connection and leaves the person outside, with a final text (main.ts).
import { tx } from "../../packages/feature/src/idioma.ts";
import { capa, RANGO } from "./capas.ts";

/** "grafico": the graphics device was lost (WebGPU). Its first button opens the same address in the WebGL2 drawing mode (apps/plaza/fallo-grafico.ts), its second one only closes the notice. "grafico-recarga": the same loss when the address already asks for WebGL2; its first button loads the world again. */
export type CausaFallo = "conexion" | "mundo" | "grafico" | "grafico-recarga";

export type OpcionesFallo = {
  causa: CausaFallo;
  /** The id of the element, so a test or an agent can find it. */
  id?: string;
  alReintentar(): void;
  alSalir(): void;
  doc?: Document;
};

export const textoFallo = (causa: CausaFallo): string => causa === "grafico-recarga"
  ? tx("You can reload the world to restore the picture.", "Puedes recargar el mundo para recuperar la imagen.")
  : causa === "grafico"
  ? tx("Try a different mode to restore the picture on this device.", "Prueba otro modo para recuperar la imagen en este dispositivo.")
  : causa === "conexion"
  ? tx("Check your connection and try again.", "Revisa tu conexión y vuelve a intentarlo.")
  : tx("The world is taking too long to load. Try again in a moment.", "El mundo tarda en cargar. Inténtalo de nuevo en un momento.");

export function montarFalloCarga(o: OpcionesFallo): { el: HTMLElement; quitar(): void } {
  const doc = o.doc ?? document, anterior = doc.activeElement as HTMLElement | null;
  const aviso = doc.createElement("div");
  aviso.id = o.id ?? "carga-fallo"; aviso.setAttribute("role", "alert"); aviso.dataset.causa = o.causa;
  // Use the injected document and the critical styles in index.html, even before the page pieces arrive.
  aviso.className = "aviso-sistema";
  const titulo = doc.createElement("h2"); titulo.className = "lb-titulo";
  const texto = doc.createElement("p"); texto.className = "lb-p"; texto.textContent = textoFallo(o.causa);
  const boton = (id: string, rotulo: string, accion: () => void): HTMLButtonElement => {
    const b = doc.createElement("button"); b.type = "button"; b.id = id; b.textContent = rotulo;
    b.className = "lb-btn";
    b.addEventListener("keydown", (e) => e.stopPropagation()); // Enter and Space press the button, not the world
    b.addEventListener("click", accion);
    return b;
  };
  const g = o.causa === "grafico" || o.causa === "grafico-recarga";
  const [idPrimero, rotulo] = o.causa === "grafico" ? ["fallo-webgl2", tx("Reopen in compatible mode", "Reabrir en modo compatible")]
    : o.causa === "grafico-recarga" ? ["fallo-recargar", tx("Reload the world", "Recargar el mundo")]
    : ["fallo-reintentar", tx("Retry", "Reintentar")];
  const reintentar = boton(idPrimero!, rotulo!, o.alReintentar);
  titulo.textContent = g ? tx("3D view interrupted", "Se interrumpió la vista 3D") : o.causa === "conexion" ? tx("No connection", "Sin conexión") : tx("Loading timed out", "Se agotó el tiempo de carga");
  reintentar.className = "lb-btn lb-primario";
  aviso.append(titulo, texto, reintentar, boton(g ? "fallo-seguir" : "fallo-salir", g ? tx("Keep going without the picture", "Seguir sin la imagen") : tx("Leave", "Salir"), o.alSalir));
  doc.body.append(aviso);
  // Only a graphics warning is dismissible: never disconnect on Back.
  if (g) capa({ id: "fallo-grafico", rango: RANGO.modal - 1, el: () => aviso,
    abierta: () => aviso.isConnected && aviso.getClientRects().length > 0, cerrar: () => o.alSalir() });
  reintentar.focus({ preventScroll: true });
  return { el: aviso, quitar: () => {
    const dentro = aviso.contains?.(doc.activeElement);
    aviso.remove();
    if (dentro) anterior?.focus?.({ preventScroll: true });
  } };
}
