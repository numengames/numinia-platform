// The server decides which switches exist, who may use them and what state they show.
// Keep each row mounted while its answer is in flight, including when reading the other group.
import { alCambiarIdioma, idiomaActivo, ligar, tx } from "../../packages/feature/src/idioma.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts";
import { textoCambio } from "../../features/funciones/panel.ts";
import { FUNCIONES } from "../../features/funciones/feature.ts";
import type { Funcion } from "../../features/funciones/feature.ts";
import { crearFila } from "./interruptor-ui.ts";
import type { FilaInterruptor } from "./interruptor-ui.ts";
import { paginasMundo } from "./gestion-mundo.ts";
import { el } from "./dom.ts";
import { boton, nota, titulo, vacio } from "./piezas.ts";
import { modeloFuncionalidades } from "./funcionalidades-logica.ts";
import type { FilaModelo, PiezaEntrada } from "./funcionalidades-logica.ts";

type Res = { ok: true } | { ok: false; why: string };
export type Funciones = { estado: { ultimoRechazo: string }; actual(): Partial<Record<Funcion, boolean>>; fija(f: Funcion): boolean; ponerFuncion(f: Funcion, si: boolean): Res };
export type Pieza = { id: string; etiqueta: string; titulo: string; encendida: string; apagada: string; interruptor: { estado: { puede: boolean; ultimoRechazo: string }; activa(): boolean; poner(activa: boolean): Res } };
export type OpcionesFuncionalidades = {
  padre?: HTMLElement;
  puedeConstruir: () => boolean;
  funcs?: Funciones;
  piezas?: Pieza[];
  ventana?: { abierto(): boolean; sincronizar(puede: boolean): void; cerrarY(fn: () => void): void };
  colocar?: () => readonly { clave: string; texto: string; activar: () => void }[];
};

export function montarFuncionalidades(o: OpcionesFuncionalidades): { panel: HTMLElement; pintar(): void } {
  const panel = el("section", { id: "panel-funcionalidades" });
  ligar(panel, "aria-label", "World features", "Funciones del mundo");
  (o.padre ?? document.body).appendChild(panel);
  const funcs = o.funcs, piezas = o.piezas ?? [];

  const crearGrupo = (id: string, nombre: () => string, icono: string, encabezado: () => string) => {
    const h = titulo(""), aviso = nota(""); aviso.classList.add("gestion-aviso");
    const contenido = el("section", { id: `${id}-mundo` }, h, aviso);
    contenido.setAttribute("role", "group");
    alCambiarIdioma(() => { h.textContent = encabezado(); });
    return { id, nombre, icono, contenido, aviso, visible: () => contenido.childElementCount > 2 };
  };
  const funciones = crearGrupo("funciones", () => tx("This world's features", "Funciones de este mundo"), "gear", () => tx("Features", "Funciones"));
  const otras = crearGrupo("piezas", () => tx("World pieces", "Piezas del mundo"), "list", () => tx("Pieces", "Piezas"));
  funciones.aviso.id = "funcionalidades-aviso";
  const paginas = paginasMundo(panel, () => tx("Features", "Funciones del mundo"), [funciones, otras]);
  const sinFilas = vacio("gear", ""); sinFilas.id = "funcionalidades-vacio";
  const { estado } = paginas;
  paginas.pag.append(sinFilas);
  const esperando = new Map<string, boolean>();
  type Dom = { fila: FilaInterruptor; notas: HTMLElement; clave: string; colocar?: HTMLButtonElement };
  const filasDom = new Map<string, Dom>();

  const pulsar = (m: FilaModelo, conPuntero: boolean): void => {
    if (esperando.has(m.id)) return;
    if (m.tipo === "funcion" && m.funcion) {
      if (!funcs || !o.puedeConstruir()) return;
      if (funcs.fija(m.funcion)) { estado.textContent = textoCambio(m.funcion, "fija", idiomaActivo()); return; }
      const quiero = !(funcs.actual()[m.funcion] ?? false), r = funcs.ponerFuncion(m.funcion, quiero);
      if (r.ok) esperando.set(m.id, quiero);
      estado.textContent = r.ok ? textoCambio(m.funcion, quiero ? "encendiendo" : "apagando", idiomaActivo()) : `No: ${r.why}`;
    } else {
      const pz = piezas.find((x) => x.id === m.id); if (!pz?.interruptor.estado.puede) return;
      const quiero = !pz.interruptor.activa(), r = pz.interruptor.poner(quiero);
      if (r.ok) esperando.set(m.id, quiero);
      estado.textContent = r.ok ? `${quiero ? tx("Turning on", "Encendiendo") : tx("Turning off", "Apagando")}: ${pz.etiqueta}…` : `No: ${r.why}`;
    }
    if (conPuntero) filasDom.get(m.id)?.fila.boton.blur();
    pintar();
  };

  const pintar = (): void => {
    const modelo = modeloFuncionalidades({
      funciones: { actual: funcs?.actual() ?? {}, fija: Object.fromEntries(FUNCIONES.map((f) => [f, funcs?.fija(f) === true])) },
      puedeConstruir: o.puedeConstruir(),
      piezas: piezas.map((p): PiezaEntrada => ({ id: p.id, etiqueta: p.etiqueta, titulo: p.titulo, activa: p.interruptor.activa(), puede: p.interruptor.estado.puede })),
      esperando: new Set(esperando.keys()), idioma: idiomaActivo(),
    });
    o.ventana?.sincronizar(modelo.hayFilas);
    if (o.ventana && !o.ventana.abierto()) { esperando.clear(); return; }
    sinFilas.hidden = modelo.hayFilas;
    if (!modelo.hayFilas) sinFilas.querySelector(".lb-vacio-t")!.textContent = modelo.vacio;
    const vivos = new Set<string>();
    for (const g of modelo.grupos) {
      const c = g.id === "funciones" ? funciones : otras;
      if (c.aviso.textContent !== modelo.aviso) c.aviso.textContent = modelo.aviso;
      if (c.contenido.getAttribute("aria-label") !== g.titulo) c.contenido.setAttribute("aria-label", g.titulo);
      let anterior: HTMLElement = c.aviso;
      for (const m of g.filas) {
        vivos.add(m.id);
        let d = filasDom.get(m.id);
        if (!d) {
          const fila = crearFila({ id: m.id, etiqueta: m.etiqueta, alPulsar: (conPuntero) => pulsar(m, conPuntero) });
          fila.boton.dataset.funcion = m.funcion ?? m.id;
          d = { fila, notas: el("div"), clave: "" }; filasDom.set(m.id, d);
        }
        const fila = d.fila.fila;
        if (anterior.nextSibling !== fila) anterior.after(fila);
        if (fila.nextSibling !== d.notas) fila.after(d.notas);
        anterior = d.notas;
        const clave = JSON.stringify(m);
        if (d.clave !== clave) {
          d.clave = clave;
          d.fila.texto.textContent = m.etiqueta; d.fila.boton.title = m.titulo;
          d.fila.aplicar(m.estado, m.ayuda);
          d.notas.replaceChildren(...m.notas.map((n) => nota(n)));
        }
        const op = m.funcion && !m.estado.esperando ? o.colocar?.().find((x) => x.clave === m.funcion) : undefined;
        let b = d.colocar;
        if (op && !b) {
          b = d.colocar = boton(op.texto, { alPulsar: () => {
            const ya = o.colocar?.().find((x) => x.clave === m.funcion); if (!ya) return;
            if (o.ventana) o.ventana.cerrarY(ya.activar); else ya.activar();
          } });
          b.classList.add("colocar"); b.id = `${m.id}-colocar`;
        }
        if (b) {
          if (op && b.textContent !== op.texto) b.textContent = op.texto;
          if (b.hidden === !!op) b.hidden = !op;
          if (b.parentNode !== fila) d.fila.boton.before(b);
        }
        const q = esperando.get(m.id);
        const pz = m.tipo === "pieza" ? piezas.find((x) => x.id === m.id) : undefined;
        if (q !== undefined && (m.estado.activa === q || (pz ? pz.interruptor.estado.ultimoRechazo : funcs?.estado.ultimoRechazo))) {
          esperando.delete(m.id);
          if (m.estado.activa === q) estado.textContent = m.tipo === "funcion" && m.funcion ? textoCambio(m.funcion, q ? "encendida" : "apagada", idiomaActivo()) : (q ? pz?.encendida : pz?.apagada) ?? "";
          d.clave = "";
        }
      }
    }
    for (const [id, d] of filasDom) if (!vivos.has(id)) { d.fila.fila.remove(); d.notas.remove(); d.colocar?.remove(); filasDom.delete(id); esperando.delete(id); }
    paginas.refrescar();
    const rechazo = funcs?.estado.ultimoRechazo || piezas.map((p) => p.interruptor.estado.ultimoRechazo).find(Boolean) || "";
    if (rechazo) { estado.textContent = `No: ${rechazo}`; if (funcs) funcs.estado.ultimoRechazo = ""; for (const p of piezas) p.interruptor.estado.ultimoRechazo = ""; }
  };
  alCambiarIdioma(pintar);
  panel.closest("dialog")?.addEventListener("toggle", pintar);
  cadaVisible(pintar, 300);
  return { panel, pintar };
}
