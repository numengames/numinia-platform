// J2b: «The world was updated: reload the page». Drawn when the server's WELCOME speaks another wire format than this page (the
// session then never joins; see packages/client/src/formato-distinto.ts). The box is in index.html (#formato-distinto, hidden,
// role=alert so screen readers read it at once) with one button that reloads; the button takes focus so Enter is enough.
import type { FormatoDistinto } from "../../packages/client/src/formato-distinto.ts";
import { ligar } from "../../packages/feature/src/idioma.ts";

type Sesion = { formatoDistinto: FormatoDistinto | null; onFormatoDistinto: ((f: FormatoDistinto) => void) | null };

export function montarFormatoDistinto(o: { session: Sesion; /** closes the socket: nothing more can be said in a format nobody reads */ cerrarConexion: () => void; recargar?: () => void }): void {
  const caja = document.getElementById("formato-distinto");
  if (!caja) return;
  const texto = caja.querySelector("p") as HTMLElement, boton = caja.querySelector("button") as HTMLButtonElement;
  ligar(caja.querySelector("h2")!, "textContent", "The world was updated", "El mundo se ha actualizado");
  ligar(texto, "textContent", "You need the new version to enter.", "Necesitas la nueva versión para entrar.");
  boton.onkeydown = (e) => e.stopPropagation();
  ligar(boton, "textContent", "Reload the page", "Recargar la página");
  boton.addEventListener("click", () => (o.recargar ?? (() => location.reload()))());
  const mostrar = (f: FormatoDistinto): void => {
    caja.hidden = false; caja.dataset.servidor = String(f.servidor); caja.dataset.pagina = String(f.pagina);
    const hud = document.getElementById("hud"); if (hud) hud.hidden = true; // the statistics block would only show a world that never started
    o.cerrarConexion();
    boton.focus();
  };
  if (o.session.formatoDistinto) mostrar(o.session.formatoDistinto);
  o.session.onFormatoDistinto = mostrar;
}
