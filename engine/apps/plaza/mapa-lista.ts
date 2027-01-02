// The HTML twin of the big map: one row per marker, nearest first, with real buttons.
import { cercanos } from "../../packages/client/src/mapa.ts";
import type { Entrada, crearRegistro } from "../../packages/client/src/mapa.ts";
import { t as tr } from "../../packages/client/src/idioma.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { boton, fila, ic, vacio } from "./piezas.ts";
import type { crearViaje } from "./mapa-viaje.ts";
import type { HostMapa, EstadoMapa, Elegido } from "./mapa-contexto.ts";

const LISTA_MAX = 400;             // C1: the big map lists everything in the world (nearest first), up to this many; the search narrows it

export function crearLista(c: {
  h: HostMapa; reg: ReturnType<typeof crearRegistro>; est: EstadoMapa;
  lista: HTMLUListElement; hLista: HTMLElement; buscar: HTMLInputElement;
  viaje: ReturnType<typeof crearViaje>;
  elegir(m: Elegido, centrar: boolean): void; pedir(): void;
}) {
  const { h, reg, est, lista, hLista, buscar, viaje, pedir } = c;

  // the HTML twin: nearest first, real buttons; rows are updated in place (focus never jumps), reordered only when
  // focus is outside the list
  const filas = new Map<string, { li: HTMLLIElement; ver: HTMLButtonElement; marcar: HTMLButtonElement; ir: HTMLButtonElement; andar: HTMLButtonElement; e: Entrada }>();
  function pintarLista(): void {
    const { yo, destino, todos, ultimos } = est;
    if (!yo) return;
    // the waypoint is listed only when it is a point of the map (a marker that is the destination already says so)
    const real = destino && todos.some((m) => m.id === destino!.id) ? "destino" : "";
    const q = buscar.value.trim().toLowerCase();
    const marcas = (q ? todos : ultimos).filter(m => m.id !== real && !m.id.startsWith("poi:") &&
      (!q || `${m.nombre} ${reg.tipo(m.tipo).nombre}`.toLowerCase().includes(q)));
    const entradas = cercanos(marcas, yo, reg, LISTA_MAX).map(e => e.id === "destino" && destino ? { ...e, id: destino.id } : e);
    const vivos = new Set(entradas.map((e) => e.id));
    const foco = lista.contains(document.activeElement);
    for (const [id, f] of filas) if (!vivos.has(id)) { if (f.li.contains(document.activeElement)) hLista.focus(); f.li.remove(); filas.delete(id); }
    for (const e of entradas) {
      let f = filas.get(e.id);
      if (!f) {
        const li = document.createElement("li"), ver = fila({ nombre: e.nombre, sub: e.texto });
        const marcar = boton(""), ir = boton("", { icono: "crosshair" }), andar = boton("", { icono: "person-simple-walk" });
        ver.classList.add("ver"); marcar.classList.add("marcar", "ic"); ir.classList.add("ir", "ic"); andar.classList.add("andar", "ic");
        f = { li, ver, marcar, ir, andar, e };
        const fx = f;
        ver.addEventListener("click", () => c.elegir({ id: fx.e.id, nombre: fx.e.nombre, tipo: fx.e.tipo, x: fx.e.x, z: fx.e.z, detalle: fx.e.detalle }, true));
        ver.addEventListener("focus", () => { est.sobre = fx.e.id; pedir(); }); ver.addEventListener("blur", () => { if (est.sobre === fx.e.id) { est.sobre = ""; pedir(); } }); // MAP2: focusing a place in the list writes its name on the map
        marcar.addEventListener("click", () => viaje.marcarDestino(fx.e));
        li.append(ver); if (h.andar) li.append(andar); if (h.teletransporte) li.append(ir); li.append(marcar);
        ir.addEventListener("click", () => viaje.irA(fx.e));
        andar.addEventListener("click", () => { viaje.irAndando(fx.e); });
        li.dataset.id = e.id;
        lista.appendChild(li); filas.set(e.id, f);
      }
      f.e = e;
      const nombre = f.ver.querySelector(".lb-fila-n")!, sub = f.ver.querySelector("small")!;
      const texto = `${reg.tipo(e.tipo).nombre} · ${e.texto}`;
      if (nombre.textContent !== e.nombre) nombre.textContent = e.nombre;
      if (sub.textContent !== texto) sub.textContent = texto;
      const es = destino?.id === e.id, mt = es ? tx("Clear destination", "Quitar destino") : tx("Set destination", "Marcar destino"), ml = `${mt}: ${e.nombre}`;
      if (f.marcar.getAttribute("aria-label") !== ml) {
        f.marcar.setAttribute("aria-label", ml); f.marcar.title = mt; f.marcar.setAttribute("aria-pressed", String(es));
        f.marcar.replaceChildren(ic(es ? "check" : "map-pin", 18));
      }
      const actual = String(est.elegido?.id === e.id);
      if (f.ver.getAttribute("aria-current") !== actual) f.ver.setAttribute("aria-current", actual);
      if (h.andar) {
        const al = tx(`Walk to ${e.nombre}`, `Ir andando a ${e.nombre}`);
        if (f.andar.getAttribute("aria-label") !== al) { f.andar.setAttribute("aria-label", al); f.andar.title = al; }
      }
      if (h.teletransporte) {
        const activo = h.teletransporte.activo(), il = activo ? tx(`Teleport to ${e.nombre}`, `Teletransportar a ${e.nombre}`) : tx("Teleport (off in this world)", "Teletransportar (apagado en este mundo)");
        if (f.ir.getAttribute("aria-label") !== il) { f.ir.setAttribute("aria-label", il); f.ir.title = il; }
        f.ir.disabled = !activo;
      }
    }
    if (!foco) {
      let siguiente = lista.firstElementChild;
      for (const e of entradas) {
        const li = filas.get(e.id)!.li;
        if (li === siguiente) siguiente = li.nextElementSibling;
        else lista.insertBefore(li, siguiente);
      }
    }
    const nada = lista.querySelector('li[data-id=""]');
    if (entradas.length) nada?.remove();
    else {
      const mensaje = q ? tx("No matches. Try another name.", "No hay coincidencias. Prueba con otro nombre.") : tr("mapa.nada");
      if (nada?.textContent !== mensaje) {
        const li = document.createElement("li"); li.dataset.id = ""; li.append(vacio("map-pin", mensaje)); lista.replaceChildren(li);
      }
    }
  }

  return pintarLista;
}
