// The codex reads the world's cards. Only a discovered plate has a name, trade or actions.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { armazon } from "./libro-base.ts";
import { boton, botonera, cabeza, datos, fila, grupo, nota, parrafo, vacio, volverALista } from "./piezas.ts";
import { leerDetalle } from "./libro-detalle.ts";
import type { ClientSession } from "../../packages/client/src/index.ts";
import type { misiones } from "../../features/misiones/client.ts";
import { dibujo } from "./libro-codice-dibujos.ts";
import { CATEGORIAS, cuenta, descubrir, laminas, nombreAccion, pista } from "./libro-codice-datos.ts";
import type { Lamina } from "./libro-codice-datos.ts";
import { guardarVistos, vistosCodice } from "./libro-codice-vigia.ts";
import { cerrarLibro, dondeEstoy, piezaLibro, sesionLibro } from "./libro-contexto.ts";
import { teclas } from "./teclas.ts";
import { perfil } from "./perfil-aparato.ts";
import { glifoDe } from "../../packages/client/src/movil.ts";
import type { Seccion } from "./libro-seccion.ts";
import "./libro-codice.css";

type Categoria = (typeof CATEGORIAS)[number];
let elegida = "";
const velada = (l: Lamina): string => `${tx("Veiled plate", "Lámina velada")} ${l.n}`;

const aventuras = () => piezaLibro("misiones") as typeof misiones | undefined;
function oficio(l: Lamina): string {
  if (!l.visto || !l.id.startsWith("pnj:")) return "";
  return aventuras()?.oficioDe(l.id.slice(4)) ?? "";
}

// A discovered person is not necessarily in reach. Check again at the actual click;
// the normal conversation controller and the server own the offer and its answers.
function conversar(id: string, aviso: HTMLElement): HTMLButtonElement {
  const cerca = (): boolean => {
    const s = piezaLibro("session") as ClientSession | undefined;
    if (!s || s.entity < 0) return false;
    const p = s.selfPosition(1);
    return !!p && s.features.reachable(p.x, p.z, p.y).some((r) => r.feature === "pnj" && r.key === id && r.intent === "hablar");
  };
  const comprobar = (): boolean => {
    const m = aventuras();
    if (m?.dialogo()) aviso.textContent = tx("Finish the current conversation first.", "Termina primero la conversación actual.");
    else if (!m?.ofrece("pnj", id)) aviso.textContent = tx("This person has nothing to say right now.", "Ahora no tiene nada que decirte.");
    else if (!cerca()) aviso.textContent = tx("Move closer to talk.", "Acércate para hablar.");
    else return true;
    return false;
  };
  const b = boton(tx("Start conversation", "Iniciar conversación"), { tipo: "primario", icono: "chat-circle-dots", alPulsar: () => {
    if (comprobar()) {
      if (aventuras()?.hablar(id).ok) { cerrarLibro(); return; }
      aviso.textContent = tx("Could not start the conversation. Try again.", "No se pudo iniciar la conversación. Vuelve a intentarlo.");
    }
    // At large type the new status line can push the focused button below the fold.
    b.scrollIntoView?.({ block: "nearest" });
  } });
  b.disabled = !comprobar();
  return b;
}

export const seccionCodice: Seccion = {
  id: "codice",
  titulo: () => tx("Codex", "Códice"),
  icono: "books",
  montar(cuerpo) {
    const { raiz, izq, pag } = armazon(cuerpo, "codice");
    let ls: Lamina[] = [], c = cuenta(ls);
    let categoria: Categoria | undefined;

    function situacion(l: Lamina, cat: Categoria, otras: string[] = []): HTMLElement {
      const donde = pista(l, dondeEstoy()), de = c.porCat[l.cat];
      const pares: [string, string][] = [];
      if (otras.length) pares.push([tx("Actions", "Acciones"), otras.map(nombreAccion).join(" · ")]);
      if (donde) pares.push([l.visto ? tx("Where it is", "Dónde está") : tx("A hint", "Una pista"), donde]);
      pares.push([tx("Plate", "Lámina"), `${l.n} ${tx("of", "de")} ${c.total}`],
        [cat.nombre(), `${de.vistas}/${de.total}`], [tx("Total discovered", "Total descubierto"), `${c.vistas}/${c.total}`]);
      return datos(pares);
    }

    function lamina(l: Lamina, cat: Categoria): void {
      pag.append(dibujo(l, cat.icono));
      if (!l.visto) {
        pag.append(...cabeza(cat.nombre(), velada(l)), parrafo(tx("Get closer to uncover this plate.", "Acércate para descubrir esta lámina.")), situacion(l, cat));
        return;
      }
      pag.append(...cabeza(oficio(l) || cat.nombre(), l.nombre));
      if (l.descripcion) pag.append(parrafo(l.descripcion));
      // Only a matching interaction has a key. Other actions stay on the plate as information.
      const feature = l.id.split(":")[0];
      const interact = sesionLibro()?.features.catalog?.features.find((f) => f.id === feature)?.state?.card?.interact;
      const a = l.acciones.find((x) => x === interact?.intent);
      if (!a) { pag.append(situacion(l, cat, l.acciones)); return; }
      const glifo = glifoDe(perfil().clase, "interactuar");
      const k = glifo === "E" ? teclas.etiqueta("usar") : glifo ?? "";
      const nombre = feature === "pesca" && a === "lanzar" ? tx("Fish", "Pescar") : nombreAccion(a);
      const control = k || tx("the action button", "el botón de acción");
      const guia = nota(interact?.hold
        ? tx(`Move closer and hold ${control}.`, `Acércate y mantén pulsado ${control}.`)
        : tx(`Move closer and press ${control}.`, `Acércate y pulsa ${control}.`));
      const info = document.createElement("div");
      guia.setAttribute("role", "status");
      const b = fila({ nombre, icono: a === "hablar" ? "chat-circle-dots" : "hand-pointing", marca: k, alPulsar: () => {
        info.hidden = !info.hidden;
        b.setAttribute("aria-expanded", String(!info.hidden));
        if (info.hidden) return;
        info.replaceChildren(guia);
        if (feature === "pnj" && a === "hablar") info.append(botonera(conversar(l.id.slice(4), guia)));
        info.append(situacion(l, cat, l.acciones.filter((x) => x !== a)));
      } });
      b.title = tx("Show location and details", "Ver ubicación y detalles");
      b.setAttribute("aria-expanded", "false");
      info.hidden = true;
      pag.append(b, info);
    }

    function pagina(cat: Categoria): void {
      categoria = cat;
      pag.replaceChildren(volverALista(raiz, tx("Categories", "Categorías")));
      const lista = ls.filter((l) => l.cat === cat.id);
      const actual = lista.find((l) => l.id === elegida) ?? lista.find((l) => l.visto) ?? lista[0];
      if (!actual) {
        pag.append(...cabeza("", cat.nombre()), vacio(cat.icono, tx("No plates in this category yet.", "Aún no hay láminas en esta categoría."), tx("Explore the world to make discoveries.", "Recorre el mundo para hacer descubrimientos.")));
        return;
      }
      elegida = actual.id;
      lamina(actual, cat);
      if (lista.length < 2) return;
      pag.append(grupo(`${cat.nombre()} · ${c.porCat[cat.id].vistas}/${lista.length}`));
      for (const l of lista) {
        pag.append(fila({ nombre: l.visto ? l.nombre : velada(l), icono: l.visto ? cat.icono : "lock-key", actual: l === actual, datos: { l: String(l.n) }, alPulsar: () => {
          elegida = l.id; pagina(cat); pag.scrollTop = 0;
          const titulo = pag.querySelector<HTMLElement>(".lb-titulo");
          if (titulo) { titulo.tabIndex = -1; titulo.focus({ preventScroll: true }); }
        } }));
      }
    }

    function listar(): void {
      const vistos = vistosCodice(), cartas = sesionLibro()?.features.cards() ?? [];
      if (descubrir(vistos, cartas, dondeEstoy())) guardarVistos();
      ls = laminas(cartas, vistos); c = cuenta(ls);
      const primera = ls.find((l) => l.id === elegida) ?? ls.find((l) => l.visto) ?? ls[0];
      categoria ??= CATEGORIAS.find((cat) => cat.id === primera?.cat) ?? CATEGORIAS[0];
      izq.replaceChildren(...cabeza(tx("Discoveries", "Descubrimientos"), seccionCodice.titulo()));
      for (const cat of CATEGORIAS) {
        const de = c.porCat[cat.id];
        const b = fila({ nombre: cat.nombre(), va: true, actual: categoria === cat, datos: { cat: cat.id }, alPulsar: () => {
          izq.querySelectorAll<HTMLElement>("[data-cat]").forEach((x) => x.setAttribute("aria-current", String(x.dataset.cat === cat.id)));
          pagina(cat); leerDetalle(raiz, pag, b);
        } });
        b.title = tx(`${de.vistas} of ${de.total} discovered`, `${de.vistas} de ${de.total} descubiertas`);
        izq.append(b);
      }
      pagina(categoria);
    }
    const baja = alCambiarIdioma(listar);
    return { refrescar: listar, reabrir: listar, desmontar: baja };
  },
};
