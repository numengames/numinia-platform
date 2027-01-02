// The builder's two lists in their windows — «Añadir» (the library) and «Objetos del mundo» (what is placed) — and the
// drag of a library piece into the world. What each list sorts and filters by is in constructor-listas.ts.
import { tx } from "../../packages/feature/src/idioma.ts";
import { icono } from "./iconos.ts";
import { esArrastre, type Cajon } from "./cajones.ts";
import { filasDeObjetos, type FilaObjeto, firmaDeLista } from "./objetos-mundo.ts";
import { biblioteca, colocados, describirModelo, estadoObjeto } from "./constructor-listas.ts";
import type { crearListaMundo, VistaLista } from "./lista-mundo.ts";
import type { ExtraConstructor } from "./constructor.ts";
import type { Builder, Res } from "./constructor-tipos.ts";
import { el } from "./dom.ts";
import { libroConstructor } from "./constructor-libro.ts";
import { boton, fila, ic } from "./piezas.ts";

export type CtxVentanas = {
  c: Builder; extra: ExtraConstructor | undefined; lienzo: HTMLCanvasElement; avisoLib: HTMLElement;
  abierto(): boolean; cajon(): Cajon | ""; abrirCajon(id: Cajon | ""): void;
  decir(t: string): void; responder(r: Res, bien?: string): void;
  irAObjeto(id: string): Res; elegirPieza(m: { id: string; nombre: string }): void;
  /** Touch controls are in use; `dedo` says a finger just showed it. */
  tactil(): boolean; dedo(): void;
  /** The preview that follows the pointer is the builder's: these move it. */
  puntero(p: { x: number; y: number }): void; seguir(x: number, y: number): void;
  empezarFantasma(m: { id: string; nombre: string; modelo: string }): void; soltarFantasma(x: number, y: number): void; quitarFantasma(): void;
};

/** `cambiarCajon(id)`: the dock changed its drawer — shut the other list and open this one if it is a list. */
export function crearVentanas(ctx: CtxVentanas): { cambiarCajon(id: Cajon | ""): void } {
  const { c, extra, lienzo, avisoLib, abierto, abrirCajon, decir, responder, irAObjeto, elegirPieza, seguir, empezarFantasma, soltarFantasma, quitarFantasma } = ctx;
  type Lista = ReturnType<typeof crearListaMundo>;
  type Pieza = ReturnType<typeof describirModelo>;
  let listas: { anadir: Lista; objetos: Lista } | undefined;
  let arrastre: { m: Pieza; x0: number; y0: number; pid: number; activo: boolean } | null = null, sinClic = false;
  function tarjeta(nombre: string, tipo: string, detalle: string, accion: string, dibujo: string, vista: VistaLista) {
    const b = vista === "lista" ? fila({ nombre, sub: [tipo, detalle].filter(t => t && t !== "›").join(" · "), va: true }) : boton(nombre);
    b.dataset.tip = `${accion}: ${nombre}`;
    b.setAttribute("aria-label", `${accion}: ${[nombre, tipo, detalle].filter(t => t && t !== "›").join(", ")}`);
    if (vista === "cuadricula") {
      const imagen = el("span", { className: "lm-imagen" });
      imagen.innerHTML = dibujo; // static silhouettes only; world data always goes through textContent
      b.append(imagen, el("span", { textContent: tipo }), el("span", { textContent: detalle }), el("span", { className: "lm-pie", textContent: accion }));
    }
    return b;
  }
  function montarListas(crear: typeof crearListaMundo) {
    const anadir = crear<Pieza>({
      ...biblioteca, id: "biblioteca", titulo: () => tx("Library", "Biblioteca"), columnas: [0, 1],
      elementos: () => c.biblioteca.map(describirModelo), clave: m => m.id,
      tarjeta(m, vista) {
        const dibujo = m.id === "farolillo" ? '<svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 9a5 5 0 1 1 10 0M9 17l8-8h10l8 8H9ZM11 17l4 19h14l4-19M19 17v19m6-19v19M12 41h20"/></svg>'
          : m.id === "baculo" ? '<svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 41 25 18 21 13 23 6 31 3 38 10 35 18 28 20 10 43M26 10l4 4 4-6"/></svg>' : icono(m.dibujo, 42);
        const b = tarjeta(m.nombre, m.tipo, vista === "lista" ? "›" : m.detalle, tx("Place", "Colocar"), dibujo, vista);
        if (vista === "cuadricula") b.firstElementChild?.append(ic("cube", 20));
        b.dataset.pieza = m.id;
        if (!ctx.tactil()) b.setAttribute("data-tip", tx(`Place ${m.nombre} or drag it into the world`, `Colocar ${m.nombre} o arrastrarlo al mundo`));
        b.onpointerdown = e => {
          if (e.pointerType === "touch") { ctx.dedo(); return; } // let a swipe scroll the sheet
          if (e.button === 0) arrastre = { m, x0: e.clientX, y0: e.clientY, pid: e.pointerId, activo: false };
        };
        return b;
      },
      elegir(m) {
        if (sinClic || !c.estado.puede) return;
        if (ctx.tactil()) return elegirPieza(m);
        const r = c.colocar(m.id);
        if (r.ok) abrirCajon("");
        responder(r, tx(`${m.nombre}: in front of you.`, `${m.nombre}: delante de ti.`));
      },
      suscribir() {
        addEventListener("pointermove", moverPieza, true);
        addEventListener("pointerup", finArrastre, true);
        addEventListener("pointercancel", finArrastre, true);
        return () => {
          removeEventListener("pointermove", moverPieza, true);
          removeEventListener("pointerup", finArrastre, true);
          removeEventListener("pointercancel", finArrastre, true);
          if (arrastre?.activo) quitarFantasma();
          arrastre = null;
        };
      },
    });
    libroConstructor(anadir, ctx.tactil).append(avisoLib);
    const filas = () => filasDeObjetos(c.lista(), extra?.mundo?.());
    const firma = (datos: FilaObjeto[]) => firmaDeLista(datos) + `|${c.estado.seleccionado}`;
    let anterior = "";
    const objetos = crear<FilaObjeto>({
      ...colocados, id: "colocados", titulo: () => tx("Placed", "Colocados"), columnas: [0, 1, 2],
      elementos() { const datos = filas(); anterior = firma(datos); return datos; }, clave: f => f.id,
      tarjeta(f, vista) {
        const b = tarjeta(f.nombre, f.tipo, estadoObjeto(f), tx("Go and edit", "Ir y editar"), icono(f.tipo === tx("Image", "Imagen") ? "image-square" : "cube", 42), vista);
        const seleccion = f.id === c.estado.seleccionado;
        b.setAttribute("aria-pressed", String(seleccion));
        if (seleccion) (b.querySelector(".lb-fila-n") ?? b.firstElementChild)?.prepend("✓ ");
        return b;
      },
      elegir(f) { const r = irAObjeto(f.id); if (!r.ok) responder(r); },
      crear: extra?.subir ? {
        nombre: () => tx("Upload object", "Subir objeto"), permitido: () => c.estado.puede,
        ejecutar() { abrirCajon(""); extra.subir?.(); },
      } : undefined,
      suscribir(repintar) {
        return c.escuchar(que => {
          if ((que === "estado" || que === "seleccion") && firma(filas()) !== anterior) repintar();
        });
      },
    });
    libroConstructor(objetos);
    for (const [id, lista] of [["anadir", anadir], ["objetos", objetos]] as const) {
      lista.ventana.addEventListener("close", () => { if (ctx.cajon() === id && !lista.abierta()) abrirCajon(""); });
    }
    return { anadir, objetos };
  }
  async function abrirLista(id: "anadir" | "objetos") {
    try {
      const { crearListaMundo } = await import("./lista-mundo.ts");
      if (ctx.cajon() !== id || !abierto()) return;
      listas ??= montarListas(crearListaMundo);
      listas[id].abrir();
      if (id === "anadir") extra?.alAbrir?.(id);
    } catch {
      if (ctx.cajon() !== id) return;
      abrirCajon(""); decir(tx("Could not open the list. Try again.", "No se pudo abrir la lista. Vuelve a intentarlo."));
    }
  }
  function moverPieza(e: PointerEvent) {
    if (!arrastre || e.pointerId !== arrastre.pid) return;
    if (!arrastre.activo) {
      if (!esArrastre(e.clientX - arrastre.x0, e.clientY - arrastre.y0)) return;
      arrastre.activo = true; empezarFantasma(arrastre.m);
    }
    ctx.puntero({ x: e.clientX, y: e.clientY });
    if (document.elementFromPoint(e.clientX, e.clientY) === lienzo) seguir(e.clientX, e.clientY);
  }
  const finArrastre = (e: PointerEvent) => {
    if (!arrastre || e.pointerId !== arrastre.pid) return;
    const a = arrastre; arrastre = null;
    if (!a.activo) return;
    sinClic = true; setTimeout(() => { sinClic = false; }, 0);
    if (e.type === "pointerup" && document.elementFromPoint(e.clientX, e.clientY) === lienzo) soltarFantasma(e.clientX, e.clientY);
    else { quitarFantasma(); decir(tx("Drop it on the world to place it.", "Suéltalo sobre el mundo para colocarlo.")); }
  };

  return {
    cambiarCajon(id) {
      if (id !== "anadir") listas?.anadir.cerrar();
      if (id !== "objetos") listas?.objetos.cerrar();
      if (id === "anadir" || id === "objetos") void abrirLista(id);
    },
  };
}
