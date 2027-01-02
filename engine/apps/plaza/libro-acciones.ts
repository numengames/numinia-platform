// Actions, spells and the separate combat sheet share the same selection and drag contract.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { nombreTecla, teclas } from "./teclas.ts";
import { el } from "./dom.ts";
import { cabeza, datos, dosPaginas, fila, ic, ilustracion, leer, parrafo, titulo, vacio, volverALista } from "./piezas.ts";
import { controles } from "./libro-acciones-controles.ts";
import { funcionesLibro, sesionLibro } from "./libro-contexto.ts";
import { cargaDeAccion, construirAcciones, MIME_ACCION, textoDeCarga } from "./libro-acciones-datos.ts";
import type { AccionLibro, EntradaAcciones } from "./libro-acciones-datos.ts";
import { huecoDeElemento, huecoDeTecla } from "./libro-acciones-barra.ts";
import type { Seccion } from "./libro-seccion.ts";
import "./libro-acciones.css";

const RETENCION_TACTIL_MS = 300, UMBRAL_PX = 8;

/** The page's registry as the pure builders read it, now. */
export function entradaAhora(): EntradaAcciones {
  const s = sesionLibro(), f = funcionesLibro();
  return { acciones: s?.features.actions() ?? [], catalogo: s?.features.catalog ?? null, apagada: (id) => f[id] === false, etiqueta: (id) => teclas.etiqueta(id), nombreTecla };
}
export function accionesAhora(): AccionLibro[] { return construirAcciones(entradaAhora()); }

export type ConfigLista = {
  id: "acciones" | "conjuros";
  titulo: () => string;
  icono: string;
  lista: () => AccionLibro[];
  vacia: () => string;
  ayudaVacia: () => string;
  seleccion?: { id: string };
  puerta?: () => HTMLButtonElement;
  terminar?: () => void;
};

export function crearSeccionDeLista(cfg: ConfigLista): Seccion {
  let elegida = "";
  return { id: cfg.id, titulo: cfg.titulo, icono: cfg.icono, montar(cuerpo) {
    const { raiz, izq, pag } = dosPaginas(cuerpo, "lb-acciones");
    const mandos = controles(pag, !!cfg.terminar);
    let lista: AccionLibro[] = [];

    function pagina(): void {
      const a = lista.find((x) => x.id === elegida);
      pag.replaceChildren();
      pag.scrollTop = 0;
      if (!a) { mandos.limpiar(); return; }
      const volver = volverALista(raiz, tx("Back to list", "Volver a la lista"));
      volver.addEventListener("click", () => izq.querySelector<HTMLElement>('[aria-current="true"]')?.focus());
      pag.append(volver);
      const dibujo = ilustracion(ic(a.icono, 76));
      if (cfg.terminar) {
        pag.append(...cabeza(tx("Activity · Spells", "Actividad · Conjuros"), a.nombre), dibujo);
        if (a.medidas) pag.append(datos(a.medidas.slice(0, 1)));
      } else {
        pag.append(dibujo, titulo(a.nombre), parrafo(a.descripcion));
        if (a.medidas) pag.append(datos(a.medidas));
      }
      mandos.mostrar(a);
      if (cfg.terminar) pag.append(fila({ nombre: tx("Finish", "Terminar"), icono: "globe-hemisphere-west", va: true, alPulsar: cfg.terminar }));
    }

    function listar(): void {
      lista = cfg.lista();
      elegida = cfg.seleccion?.id ?? elegida;
      if (!lista.some((x) => x.id === elegida)) elegida = lista[0]?.id ?? "";
      izq.replaceChildren(...cabeza(cfg.terminar ? tx("Skills", "Habilidades") : tx("Action bar", "Botonera"), cfg.titulo()));
      if (!lista.length) { izq.append(vacio(cfg.icono, cfg.vacia(), cfg.ayudaVacia())); raiz.classList.remove("lb-leyendo"); }
      const filas = el("div", { className: "c09-lista" });
      for (const a of lista) {
        const f = fila({ nombre: a.nombre, va: true, actual: a.id === elegida, datos: { sel: a.id } });
        f.draggable = true;
        f.title = tx(`${a.descripcion}. Drag to a slot or press its number.`, `${a.descripcion}. Arrastra a un hueco o pulsa su número.`);
        filas.append(f);
      }
      if (lista.length) izq.append(filas);
      if (lista.length && cfg.puerta) izq.append(cfg.puerta());
      pagina();
    }

    function seleccionar(id: string) {
      elegida = id;
      if (cfg.seleccion) cfg.seleccion.id = elegida;
      leer(raiz);
      izq.querySelectorAll<HTMLElement>("[data-sel]").forEach((x) => x.setAttribute("aria-current", String(x.dataset.sel === elegida)));
      pagina();
    }
    izq.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-sel]"); if (!b) return;
      seleccionar(b.dataset.sel!);
      if (!e.detail) mandos.enfocar();
    });
    // Digits belong to the chosen slot picker, never to the world behind it.
    raiz.addEventListener("keydown", (e) => {
      const t = e.target as HTMLElement, h = huecoDeTecla(e.key);
      if (h < 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || t.matches("input")) return;
      const b = t.closest<HTMLElement>("[data-sel]");
      if (!b && !pag.contains(t)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat || h >= mandos.cantidad()) return;
      if (b && b.dataset.sel !== elegida) seleccionar(b.dataset.sel!);
      const hueco = pag.querySelector<HTMLButtonElement>(`[data-posicion="${h}"]`);
      if (hueco) { hueco.click(); return; }
      const a = lista.find((x) => x.id === elegida);
      if (a && !pag.querySelector("input")) void mandos.poner(a, h);
    });
    izq.addEventListener("dragstart", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-sel]"); if (!b || !e.dataTransfer) return;
      const a = lista.find((x) => x.id === b.dataset.sel); if (!a) return;
      e.dataTransfer.setData(MIME_ACCION, textoDeCarga(cargaDeAccion(a.id)));
      e.dataTransfer.setData("text/plain", a.nombre);
      e.dataTransfer.effectAllowed = "copy";
    });
    // A short hold distinguishes a finger drag from scrolling the list.
    type Arrastre = { a: AccionLibro; dedo: number; fantasma: HTMLElement; x0: number; y0: number; t0: number; vivo: boolean; origen: HTMLElement };
    let arr: Arrastre | null = null;
    const fin = (): void => { if (arr) { arr.fantasma.remove(); arr.origen.draggable = true; } arr = null; };
    izq.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" || !e.isPrimary) return;
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-sel]"); const a = b && lista.find((x) => x.id === b.dataset.sel); if (!b || !a) return;
      b.draggable = false;
      const fantasma = el("div", { className: "c09-fantasma" }, ic(a.icono, 28));
      arr = { a, dedo: e.pointerId, fantasma, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, vivo: false, origen: b };
    });
    raiz.addEventListener("pointermove", (e) => {
      if (!arr || arr.dedo !== e.pointerId) return;
      if (!arr.vivo) {
        if (Math.hypot(e.clientX - arr.x0, e.clientY - arr.y0) < UMBRAL_PX) return;
        if (e.timeStamp - arr.t0 < RETENCION_TACTIL_MS) { fin(); return; }
        // A phone sheet covers the HUD: bring its slots to the finger before hiding the list.
        raiz.setPointerCapture(e.pointerId);
        arr.vivo = true;
        seleccionar(arr.a.id);
        mandos.elegir(arr.a, false, true);
        (raiz.closest("dialog") ?? document.body).append(arr.fantasma);
      }
      arr.fantasma.style.left = `${e.clientX}px`; arr.fantasma.style.top = `${e.clientY}px`;
    });
    raiz.addEventListener("touchmove", (e) => { if (arr && e.timeStamp - arr.t0 >= RETENCION_TACTIL_MS && e.cancelable) e.preventDefault(); }, { passive: false });
    raiz.addEventListener("pointerup", (e) => {
      const a = arr; if (!a || e.pointerId !== a.dedo) return;
      fin(); if (!a.vivo) return;
      const debajo = document.elementFromPoint(e.clientX, e.clientY), h = huecoDeElemento(debajo);
      const b = debajo?.closest<HTMLButtonElement>(".lb-acc-hueco");
      if (b && pag.contains(b)) b.click();
      else if (h) void mandos.poner(a.a, h.hueco, h.fila);
      else mandos.decir(tx("Tap a slot to place it.", "Toca un hueco para colocarla."), false);
    });
    raiz.addEventListener("pointercancel", fin);
    izq.addEventListener("contextmenu", (e) => { if (arr) e.preventDefault(); });

    const baja = alCambiarIdioma(listar);
    return { refrescar: listar, reabrir: listar, desmontar: () => { fin(); baja(); mandos.desmontar(); } };
  } };
}

export const seccionAcciones: Seccion = crearSeccionDeLista({
  id: "acciones", titulo: () => tx("Actions", "Acciones"), icono: "hand-pointing", lista: accionesAhora,
  vacia: () => tx("No actions here yet.", "Aún no hay acciones aquí."),
  ayudaVacia: () => tx("You can set keys here when this world offers actions.", "Aquí podrás asignar teclas cuando este mundo ofrezca acciones."),
});
