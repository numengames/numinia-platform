// U1R: what the page says while its socket is lost and being made again. One notice (the world's connection notice, `#mundo-lleno`, role=alert,
// so screen readers read it at once), «Reconnecting… (attempt n of N)» while it tries, and after the last attempt a «Retry» button (a real
// <button>: reachable with the keyboard and by agents). The policy and the sockets live in packages/client/src/reconexion.ts; this only shows them.
import { tx } from "../../packages/feature/src/idioma.ts";
import { INTENTOS_MAX, type EstadoConexion, type TransporteReconectable } from "../../packages/client/src/reconexion.ts";
import { boton, parrafo, titulo } from "./piezas.ts";

/** A final closure never reconnects automatically. Only the person can reopen the page. */
export function avisoFinal(aviso: HTMLElement, causa: "cerrado" | "silencio" | "otra" | "salido" | "visitas" | "red", detalle = ""): void {
  const max = /max (\d+)/.exec(detalle)?.[1];
  const [nombre, ayuda] = causa === "cerrado" ? [tx("Session closed", "Sesión cerrada"), detalle]
    : causa === "visitas" ? [tx("Too many new visitors from your network", "Demasiadas visitas nuevas desde tu red"), tx("Wait a minute before trying again.", "Espera un minuto antes de volver a intentarlo.")]
    : causa === "red" ? [tx("Too many connections from your network", "Demasiadas conexiones desde tu red"), tx(`Close other tabs or devices connected to this world${max ? ` (limit: ${max})` : ""}.`, `Cierra otras pestañas o dispositivos conectados a este mundo${max ? ` (máximo: ${max})` : ""}.`)]
    : causa === "otra" ? [tx("Session moved", "Sesión en otra ventana"), tx("You entered this world from another window. Reload to play here instead.", "Has entrado desde otra ventana. Recarga la página si prefieres jugar aquí.")]
    : [causa === "salido" ? tx("You left the world", "Has salido del mundo") : tx("Connection lost", "Se cortó la conexión"), tx("Reload the page to enter again.", "Recarga la página para volver a entrar.")];
  recargar(aviso, nombre!, ayuda!);
}

export function avisoAforo(aviso: HTMLElement, motivo: string, mundo?: string): void {
  const max = /\d+\/(\d+)/.exec(motivo)?.[1];
  recargar(aviso, mundo ? tx(`«${mundo}» is full`, `No queda sitio en «${mundo}»`) : tx("This world is full", "Este mundo está lleno"),
    (max ? tx(`Capacity: ${max}. `, `Aforo: ${max}. `) : "") + tx("Wait a while and reload the page.", "Espera un rato y recarga la página."));
}

function recargar(aviso: HTMLElement, nombre: string, ayuda: string): void {
  const b = boton(tx("Reload the page", "Recargar la página"), { tipo: "primario", alPulsar: () => location.reload() });
  aviso.replaceChildren(titulo(nombre), parrafo(ayuda), b);
  aviso.hidden = false;
  b.focus({ preventScroll: true });
}

export type ReconexionUI = {
  /** True while a notice of ours is on screen (the silence watcher then keeps quiet: ours is the better message). */
  activa(): boolean;
  /** What the page exposes to tests and agents: `__numinia.conexion`. */
  estado(): { estado: EstadoConexion; intento: number; maximo: number };
};

export function montarReconexion(o: { transporte: TransporteReconectable; aviso: HTMLElement; alCortar: () => void; recovered: (text: string) => void }): ReconexionUI {
  const { transporte, aviso } = o;
  let activa = false;
  aviso.onkeydown = (e) => e.stopPropagation();
  const mostrar = (estado: EstadoConexion, intento: number): void => {
    if (estado === "conectada") {
      if (!activa) return;
      activa = false; aviso.hidden = true; aviso.replaceChildren();
      o.recovered(tx("Connection restored.", "Conexión restablecida."));
      return;
    }
    if (!activa) o.alCortar(); // the first time: stop predicting and sending until the world answers again
    activa = true;
    aviso.replaceChildren(titulo(tx("Connection lost", "Se perdió la conexión")));
    if (estado === "reconectando") {
      aviso.append(parrafo(tx(`Reconnecting… (attempt ${Math.max(1, intento)} of ${INTENTOS_MAX})`, `Reconectando… (intento ${Math.max(1, intento)} de ${INTENTOS_MAX})`)));
    } else {
      aviso.append(parrafo(tx("Check your connection and try again.", "Revisa tu conexión y vuelve a intentarlo.")));
      const b = boton("", { tipo: "primario", alPulsar: () => transporte.reintentar() });
      b.id = "reconectar"; b.textContent = tx("Retry", "Reintentar");
      aviso.append(b);
      queueMicrotask(() => b.focus({ preventScroll: true }));
    }
    aviso.hidden = false;
  };
  transporte.alCambiar(mostrar);
  // the network came back, or the tab was shown again: do not wait out the rest of the pause
  addEventListener("online", () => transporte.adelantar());
  document.addEventListener("visibilitychange", () => { if (!document.hidden) transporte.adelantar(); });
  return { activa: () => activa, estado: () => ({ estado: transporte.estado, intento: transporte.intento, maximo: INTENTOS_MAX }) };
}
