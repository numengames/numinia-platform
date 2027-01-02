// The chosen marker or ground point, and the actions the world offers there.
import { enPalabras, type crearRegistro } from "../../packages/client/src/mapa.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { boton, botonera, grupo, ic, nota } from "./piezas.ts";
import * as mapa from "./mapa-dom.ts";
import type { crearViaje } from "./mapa-viaje.ts";
import type { HostMapa, EstadoMapa } from "./mapa-contexto.ts";

export function crearDetalle(c: {
  h: HostMapa; reg: ReturnType<typeof crearRegistro>; est: EstadoMapa; detalle: HTMLElement;
  viaje: ReturnType<typeof crearViaje>; cerrarVentana(): void;
}) {
  const { h, reg, est, detalle, viaje, cerrarVentana } = c;
  return function pintarDetalle(): void {
    const { yo, destino, elegido: e } = est;
    const teniaFoco = detalle.contains(document.activeElement);
    detalle.replaceChildren();
    const acciones = botonera();
    if (!e) {
      const pasos = est.ultimos.some(m => m.tipo === "objetivo");
      detalle.append(nota(pasos ? tx("Choose a numbered step to see how to get there.", "Elige un paso numerado para ver cómo llegar.")
        : tx("Pick a point or find a marker below the layers.", "Elige un punto o busca una marca bajo las capas.")));
    } else {
      const nombre = grupo(e.nombre);
      const texto = [reg.tipo(e.tipo).nombre, yo && enPalabras(e.x - yo.x, e.z - yo.z), e.detalle].filter(Boolean).join(" · ");
      detalle.append(nombre, nota(texto));
      const marcado = destino?.id === e.id;
      const marcar = boton(marcado ? tx("Clear destination", "Quitar destino") : tx("Set destination", "Marcar destino"), {
        tipo: h.andar ? undefined : "primario", alPulsar: () => viaje.marcarDestino(e),
      });
      acciones.append(marcar);
      if (h.andar) {
        const a = mapa.boton(tx("Go", "Ir"), tx(`Go: walk to ${e.nombre}`, `Ir andando a ${e.nombre}`));
        a.prepend(ic("person-simple-walk", 18));
        a.addEventListener("click", () => { viaje.irAndando(e); });
        a.classList.add("andar"); acciones.append(a);
      }
      if (h.puedeEditar?.(e) && h.alEditar) {
        const ed = boton(tx("Edit this object", "Editar este objeto"), { alPulsar: () => { if (h.alEditar!(e)) cerrarVentana(); } });
        ed.classList.add("editar"); acciones.append(ed);
      }
      if (h.teletransporte) {
        const activo = h.teletransporte.activo();
        const g = boton(activo ? tx("Teleport", "Teletransportar") : tx("Teleport (off in this world)", "Teletransportar (apagado en este mundo)"), { alPulsar: () => viaje.irA(e) });
        g.disabled = !activo; acciones.append(g);
      }
    }
    if (viaje.puedeVolver() && h.teletransporte) {
      const v = boton(tx("Back to where you were", "Volver a donde estabas"), { icono: "arrow-u-up-left", alPulsar: () => { viaje.volver(); } });
      v.classList.add("volver"); v.disabled = !h.teletransporte.activo(); acciones.append(v);
    }
    if (acciones.childElementCount) detalle.append(acciones);
    if (teniaFoco) acciones.querySelector("button")?.focus();
  };
}
