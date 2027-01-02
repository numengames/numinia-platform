// Choose a family, search its actions, unfold an action for all the ways to do it.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { ACCIONES, nombreTecla, teclas } from "./teclas.ts";
import { el } from "./dom.ts";
import { armazon } from "./libro-base.ts";
import { cabeza, campo, datos, fila, nota, parrafo, titulo, vacio, volverALista } from "./piezas.ts";
import { leerDetalle } from "./libro-detalle.ts";
import { funcionesLibro, sesionLibro } from "./libro-contexto.ts";
import { construirSaber, porFamilia } from "./libro-saber-datos.ts";
import type { FamiliaId, Saber } from "./libro-saber-datos.ts";
import type { Seccion } from "./libro-seccion.ts";
import "./libro-saber.css";

let elegida: FamiliaId = "moverte";
const normalizar = (s: string): string => s.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function saberAhora(): Saber[] {
  const s = sesionLibro(), f = funcionesLibro();
  return construirSaber({
    acciones: ACCIONES, etiqueta: (id) => {
      const k = teclas.principal(id);
      if (k === "Space") return tx("Space", "Espacio");
      return k === "ShiftLeft" ? k : nombreTecla(k);
    }, catalogo: s?.features.catalog ?? null,
    botones: s?.features.actions() ?? [], apagada: (id) => f[id] === false, nombreTecla,
  });
}

function detalle(s: Saber): HTMLElement {
  // The row already lists all effective keys, even when expanded.
  const texto = el("div"), vias: [string, string][] = [];
  if (s.que) texto.append(parrafo(s.completa ?? s.que));
  if (s.botones.length) vias.push([tx("Button", "Botón"), s.botones.join(" · ")]);
  if (s.cerca.length) vias.push([tx("Up close", "De cerca"), s.cerca.join(" · ")]);
  if (s.agente.length) vias.push([tx("Ask your agent", "Pídeselo a tu agente"), s.agente.join(" · ")]);
  if (vias.length) texto.append(datos(vias));
  else if (!s.teclas.length) texto.append(nota(tx("No key assigned.", "No tiene tecla asignada.")));
  return texto;
}

export const seccionSaber: Seccion = {
  id: "saber",
  titulo: () => tx("Know-how", "Saber hacer"),
  icono: "lightning",
  montar(cuerpo) {
    const { raiz, izq, pag } = armazon(cuerpo, "saber");
    const lista = el("div");
    let familias: ReturnType<typeof porFamilia> = [], abierta = "", filtro = "";

    function acciones(): void {
      const q = normalizar(filtro);
      const items = familias.find((g) => g.familia.id === elegida)?.items ?? [];
      lista.replaceChildren();
      for (const s of items) {
        if (q && !normalizar([s.nombre, ...s.teclas, ...s.botones, ...s.agente, ...s.cerca].join(" ")).includes(q)) continue;
        const sub = s.id === "tecla:director" ? tx("Only if you can direct", "Solo si tienes permiso para dirigir")
          : s.id === "tecla:pantalla" ? tx("Sit facing a screen that’s playing", "Siéntate frente a una pantalla en reproducción")
          : s.teclas.slice(1).join(" · ");
        const b = fila({ nombre: s.nombre, sub, marca: s.teclas[0], datos: { sel: s.id }, alPulsar: () => {
          const anterior = lista.querySelector("[aria-expanded=true]");
          anterior?.nextElementSibling?.remove();
          anterior?.setAttribute("aria-expanded", "false");
          abierta = anterior === b ? "" : s.id;
          if (abierta) { b.setAttribute("aria-expanded", "true"); b.after(detalle(s)); }
        } });
        b.setAttribute("aria-expanded", String(abierta === s.id));
        lista.append(b);
        if (abierta === s.id) lista.append(detalle(s));
      }
      if (!lista.childElementCount) {
        const nada = vacio("magnifying-glass", tx("No matching actions.", "No hay acciones que coincidan."), tx("Try another name or key.", "Prueba con otro nombre o tecla."));
        nada.setAttribute("role", "status");
        lista.append(nada);
      }
    }

    function pagina(): void {
      const g = familias.find((x) => x.familia.id === elegida);
      pag.replaceChildren(volverALista(raiz, tx("Families", "Familias")));
      if (!g) { pag.append(vacio("lightning", tx("Nothing to learn here yet.", "Aún no hay nada que aprender aquí."))); return; }
      const buscar = campo({ rotulo: tx("Search actions", "Buscar acción"), tipo: "search", valor: filtro, alEscribir: (v) => { filtro = v; acciones(); } });
      pag.append(titulo(g.familia.nombre()), buscar, lista);
      acciones();
    }

    function listar(): void {
      familias = porFamilia(saberAhora());
      if (!familias.some((g) => g.familia.id === elegida)) elegida = familias[0]?.familia.id ?? "moverte";
      izq.replaceChildren(...cabeza(tx("By family", "Por familia"), seccionSaber.titulo()));
      for (const { familia } of familias) {
        const boton = fila({ nombre: familia.nombre(), actual: familia.id === elegida, va: true, datos: { familia: familia.id }, alPulsar: () => {
          if (elegida !== familia.id) { filtro = ""; abierta = ""; }
          elegida = familia.id;
          izq.querySelectorAll<HTMLElement>("[data-familia]").forEach((b) => b.setAttribute("aria-current", String(b.dataset.familia === elegida)));
          pagina(); leerDetalle(raiz, pag, boton);
        } });
        izq.append(boton);
      }
      pagina();
    }
    const baja = alCambiarIdioma(listar), bajaTeclas = teclas.alCambiar(listar);
    return { refrescar: listar, desmontar: () => { baja(); bajaTeclas(); } };
  },
};
