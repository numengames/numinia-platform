// The map's filter: a panel apart with one list by kind, each with its switch.
import type { Marcador, crearRegistro } from "../../packages/client/src/mapa.ts";
import { agrupar, type Capas } from "../../packages/client/src/mapa-interes.ts";
import { t as tr } from "../../packages/client/src/idioma.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { boton, fila, interruptor, nota, vacio } from "./piezas.ts";
import { vestirMarco } from "./marco-casa.ts";
import { nombreCapa } from "./mapa-leyenda.ts";
import type { EstadoMapa } from "./mapa-contexto.ts";

export function crearFiltro(c: {
  reg: ReturnType<typeof crearRegistro>; est: EstadoMapa;
  capas(): Capas; ponerCapa(id: string, si: boolean): void;
  irAlPunto(m: Marcador): void; marcarDestino(m: Marcador): void;
}) {
  const { reg, est } = c;

  const filtro = document.createElement("dialog"); filtro.id = "mapa-filtro"; filtro.className = "panel-j5"; filtro.setAttribute("aria-labelledby", "mapa-filtro-titulo");
  {
    const cab = document.createElement("header"), h2 = document.createElement("h2"), x = boton("", { alPulsar: () => filtro.close() });
    h2.id = "mapa-filtro-titulo"; h2.textContent = tr("mapa.filtro");
    x.className = "cerrar"; cab.append(h2, x);
    const cuerpo = document.createElement("div"); cuerpo.className = "cuerpo";
    const ayuda = nota(tr("mapa.filtro.ayuda"));
    const ul = document.createElement("ul"); ul.className = "filtro"; ul.setAttribute("aria-labelledby", h2.id);
    cuerpo.append(ayuda, ul); filtro.append(cab, cuerpo); vestirMarco(filtro, { marco: "otro" }); document.body.appendChild(filtro);
    for (const t of ["pointerdown", "wheel", "keydown"]) filtro.addEventListener(t, (e) => e.stopPropagation()); // a panel's touches and keys are its own (the browser still closes it on Escape)
  }
  const listaFiltro = filtro.querySelector("ul.filtro") as HTMLUListElement;
  let filtroFirma = "", filtroVolver: Element | null = null;
  function pintarFiltro(): void {
    const { todos, destino } = est;
    // A pin is not a second place. A free point keeps its own id so its pin can be cleared here too.
    const marcas = !destino ? todos : todos.some(m => m.id === destino.id)
      ? todos.filter(m => m.id !== "destino")
      : todos.map(m => m.id === "destino" && destino ? { ...m, id: destino.id } : m);
    const grupos = agrupar(marcas, c.capas());
    const firma = JSON.stringify(grupos.map((g) => [g.id, g.activa, g.items.map((m) => [m.id, m.nombre, m.tipo, destino?.id === m.id])]));
    if (firma === filtroFirma) return;
    filtroFirma = firma;
    const antes = document.activeElement instanceof HTMLElement && listaFiltro.contains(document.activeElement) ? document.activeElement.dataset.foco ?? "" : "";
    listaFiltro.replaceChildren();
    if (!grupos.length) { const li = document.createElement("li"); li.append(vacio("map-pin", tr("mapa.filtro.vacio"))); listaFiltro.append(li); return; }
    for (const g of grupos) {
      const li = document.createElement("li"), cab = document.createElement("label"), cb = interruptor(g.activa, si => c.ponerCapa(g.id, si));
      li.className = "grupo"; li.dataset.capa = g.id; li.dataset.activa = String(g.activa);
      cb.dataset.capa = g.id; cb.dataset.foco = `capa:${g.id}`;
      cb.addEventListener("keydown", e => { if (e.key === "Enter" && !e.repeat) { e.preventDefault(); cb.click(); } });
      const nombre = nombreCapa(g.id);
      cb.setAttribute("aria-label", tr("mapa.filtro.mostrar").replace("{tipo}", nombre));
      cab.className = "lb-ajuste"; cab.append(`${nombre} · ${g.total}`, cb); li.append(cab);
      if (g.activa) { // a switched-off group is collapsed: only its heading and its count
        const ul = document.createElement("ul"); ul.className = "items";
        for (const m of g.items) {
          const item = document.createElement("li"), ver = fila({ nombre: m.nombre, icono: reg.tipo(m.tipo).icono || "map-pin", alPulsar: () => { filtroVolver = null; c.irAlPunto(m); } });
          ver.classList.add("ver"); ver.dataset.foco = `ver:${m.id}`;
          const es = destino?.id === m.id, et = es ? tx(`Clear destination: ${m.nombre}`, `Quitar destino: ${m.nombre}`) : tr("mapa.filtro.fijar").replace("{nombre}", m.nombre);
          const fijar = boton("", { icono: es ? "check" : "push-pin", titulo: et }); fijar.classList.add("fijar", "ic"); fijar.dataset.foco = `fijar:${m.id}`;
          fijar.setAttribute("aria-label", et); fijar.setAttribute("aria-pressed", String(es));
          fijar.addEventListener("click", () => { c.marcarDestino(m); });
          item.append(ver, fijar); ul.append(item);
        }
        li.append(ul);
      }
      listaFiltro.append(li);
    }
    if (antes) [...listaFiltro.querySelectorAll<HTMLElement>("[data-foco]")].find((e) => e.dataset.foco === antes)?.focus({ preventScroll: true }); // a rebuild keeps your place
  }
  function abrirFiltro(desde?: Element | null): void {
    if (filtro.open) return;
    filtroVolver = desde ?? document.activeElement; filtroFirma = ""; pintarFiltro();
    filtro.showModal();
  }
  filtro.addEventListener("close", () => { const v = filtroVolver; filtroVolver = null; if (v instanceof HTMLElement && v.isConnected) v.focus({ preventScroll: true }); });

  return { abrir: abrirFiltro, pintar: pintarFiltro, cerrar: (): void => filtro.close(), abierto: (): boolean => filtro.open };
}
