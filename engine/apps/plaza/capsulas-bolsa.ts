// The Backpack's Capsules tab. Each draggable row selects a card; throwing, binding to the bar and
// picking up all are explicit actions. The page box supplies the kinds and limits, not the UI.
import type { Enlace } from "../../features/capsulas/pagina.ts";
import { accionDe } from "../../features/capsulas/tipos.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import { boton, botonera, cabeza, fila, ic, ilustracion, nota, titulo, vacio } from "./piezas.ts";

export const FILTRO_CAPSULAS = "capsulas";
export type Fila = { tipo: string; accion: string; nombre: string; color: string; fuera: number };
export type Fuente = Pick<Enlace, "tipos" | "afuera" | "describir">;
export function filasCapsulas(f: Fuente): Fila[] {
  const fuera = f.afuera();
  return f.tipos().map((tipo) => ({ tipo, accion: accionDe(tipo), ...f.describir(tipo), fuera: fuera.filter((x) => x.tipo === tipo).length }));
}
export const lineaFila = (r: Pick<Fila, "fuera">, max: number): string => (r.fuera ? tx(`${r.fuera} out · up to ${max} at once`, `${r.fuera} fuera · hasta ${max} a la vez`) : tx(`Throw it from your back · up to ${max} at once`, `Lánzala desde la espalda · hasta ${max} a la vez`));

type Barra = { medidasDeLaBarra(): { filas: number; porFila: number }; rotuloDeHueco(f: number, h: number): string; soltarEnHueco(f: number, h: number, c: { tipo: "accion"; id: string }): { ok: true } | { ok: false; why: string }; MIME_ACCION: string; textoDeArrastre(c: { tipo: "accion"; id: string }): string };
export type Deps = { pagina: Pick<Enlace, "tipos" | "afuera" | "describir" | "max" | "lanzar" | "recogerTodas">; anunciar: (t: string) => void; barra: () => Promise<Barra>; detalle?: HTMLElement; verDetalle?(): void };

export function montarCapsulasBolsa(d: Deps) {
  const raiz = el("div", { className: "bolsa-capsulas" }); raiz.hidden = true; raiz.setAttribute("role", "tabpanel");
  const detalle = d.detalle ?? el("div");
  let bar: Barra | null = null, eligiendo: string | null = null, elegida = "", espera = 0;
  const cancelar = () => { eligiendo = null; espera++; };
  const traerBarra = (): Promise<boolean> => d.barra().then((m) => { bar = m; return true; }, () => false);
  const sinBarra = (): void => d.anunciar(tx("The action bar did not load. Try again, or reload the page.", "La barra de acciones no se ha cargado. Vuelve a intentarlo o recarga la página."));
  void traerBarra();
  const enfocar = () => detalle.querySelector<HTMLElement>(eligiendo ? ".capsula-hueco" : ".capsula-elegida .capsula-barra")?.focus();
  function elegirHueco(r: Fila) {
    elegida = r.tipo; eligiendo = eligiendo === r.tipo ? null : r.tipo; const vez = ++espera;
    pintar(); enfocar();
    if (eligiendo && !bar) void traerBarra().then((ok) => {
      if (vez !== espera || raiz.hidden) return;
      if (!ok) eligiendo = null;
      pintar(); enfocar(); if (!ok) sinBarra();
    });
  }
  function huecos(r: Fila, b: Barra) {
    const g = el("div", { className: "capsula-huecos" }); g.setAttribute("role", "group"); g.setAttribute("aria-label", tx("Action bar slot", "Hueco de la barra de acciones"));
    const { filas, porFila } = b.medidasDeLaBarra();
    for (let f = 0; f < filas; f++) for (let h = 0; h < porFila; h++) {
      const num = b.rotuloDeHueco(f, h), x = boton(num); x.className += " en-barra-hueco capsula-hueco";
      x.setAttribute("aria-label", tx(`Slot ${num}`, `Hueco ${num}`));
      x.addEventListener("click", () => {
        const s = b.soltarEnHueco(f, h, { tipo: "accion", id: r.accion });
        d.anunciar(s.ok ? tx(`${r.nombre} capsule is on slot ${num} of the bar`, `La cápsula ${r.nombre} está en el hueco ${num} de la barra`) : s.why);
        if (s.ok) { cancelar(); pintar(); enfocar(); }
      });
      g.append(x);
    }
    return g;
  }
  function pintar(): void {
    const filas = filasCapsulas(d.pagina), max = d.pagina.max(), n = d.pagina.afuera().length;
    if (!filas.some((r) => r.tipo === elegida)) { cancelar(); elegida = filas[0]?.tipo ?? ""; }
    raiz.replaceChildren(...cabeza(tx("When the world offers them", "Cuando el mundo las ofrece"), tx("Capsules", "Cápsulas")));
    detalle.replaceChildren();
    if (!filas.length) raiz.append(vacio("package", tx("This world offers no capsules.", "Este mundo no ofrece cápsulas.")));
    for (const r of filas) {
      const actual = r.tipo === elegida;
      const sub = r.fuera ? lineaFila(r, max) : n >= max ? tx("Limit reached", "Límite alcanzado") : tx("Available", "Disponible");
      const elegir = fila({ icono: "package", nombre: r.nombre, sub, actual, va: true, alPulsar: () => {
        cancelar(); elegida = r.tipo; pintar(); raiz.querySelector<HTMLElement>('[aria-current="true"]')?.focus(); d.verDetalle?.();
      } });
      elegir.title = lineaFila(r, max);
      const item = el("div", { className: "capsula-fila", draggable: true }, elegir); item.dataset.tipo = r.tipo;
      item.addEventListener("dragstart", (e) => {
        if (!bar || !e.dataTransfer) { e.preventDefault(); if (!bar) void traerBarra().then((ok) => { if (!ok) sinBarra(); }); return; }
        e.dataTransfer.setData(bar.MIME_ACCION, bar.textoDeArrastre({ tipo: "accion", id: r.accion })); e.dataTransfer.effectAllowed = "copy";
      });
      raiz.append(item);
      const lanzar = boton(tx("Throw", "Lanzar"), { tipo: "primario", alPulsar: () => { const x = d.pagina.lanzar(r.tipo); if (!x.ok) d.anunciar(x.why); } });
      lanzar.className += " capsula-lanzar"; lanzar.disabled = n >= max;
      lanzar.setAttribute("aria-label", tx(`Throw a capsule: ${r.nombre}`, `Lanzar una cápsula: ${r.nombre}`));
      const poner = boton(tx("Put on the bar", "Poner en la barra"), { icono: "hand-pointing", alPulsar: () => elegirHueco(r) });
      poner.className += " capsula-barra"; poner.setAttribute("aria-expanded", String(eligiendo === r.tipo));
      poner.setAttribute("aria-label", tx(`Put the ${r.nombre} capsule on the action bar: then choose a slot number`, `Poner la cápsula ${r.nombre} en la barra de acciones: luego elige un número de hueco`));
      const card = el("section", { hidden: !actual, className: actual ? "capsula-elegida" : "" }, ilustracion(ic("package", 56)), titulo(r.nombre), botonera(lanzar, poner));
      if (n >= max) card.append(nota(tx("Pick up a capsule before throwing another.", "Recoge una cápsula antes de lanzar otra.")));
      if (eligiendo === r.tipo && bar) card.append(huecos(r, bar));
      detalle.append(card);
    }
    const todas = boton("", { alPulsar: () => { const x = d.pagina.recogerTodas(); if (!x.ok) d.anunciar(x.why); } });
    todas.textContent = tx(`Pick up all (${n})`, `Recoger todas (${n})`); todas.className += " capsula-todas"; todas.hidden = todas.disabled = n === 0;
    raiz.append(todas); if (!d.detalle) raiz.append(detalle);
  }
  return { el: raiz, pintar, cancelar };
}
