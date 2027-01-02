// frases (Y29) — the page part: a button in the top bar, a key (the action «Phrases») and a dialog with the closed list,
// grouped, as real buttons (≥ 44 px, text always visible, same order every time). Picking one asks features/frases:
// the server checks it and tells whoever is within 20 m, in their own language. Focus goes to the first phrase and
// comes back on close (crearDialogo). Lazy: the dialog is built when first needed. In VR the HTML is not drawn: the
// bubble over the speaker and the `frase` verb (chat order, agents) are.
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import { crearDialogo } from "./paneles.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { icono } from "./iconos.ts";
import { idiomaDe, LISTA } from "../../features/frases/frases.ts";
import type { Frase } from "../../features/frases/pagina.ts";
import { gancho } from "../../features/frases/client.ts";
import { el } from "./dom.ts";
import { fila, nota, pestanas, vacio } from "./piezas.ts";

await import("./frases-estilo.ts").catch(() => null); // the panel's look (CSS) is in before this module is; under node (the tests) there is no CSS and it does not matter

type Res = { ok: true } | { ok: false; why: string };
type Pagina = {
  lista(): Frase[]; decir(id: string): Res;
  repintar(): void;
};

export function montarFrases(frases: Pagina, o: { barra?: HTMLElement | null; idioma?: () => string } = {}): { abrir(): void; cerrar(): void; abierto(): boolean } {
  const idioma = o.idioma ?? (() => document.documentElement.lang);
  // pulido-hud: an icon like its neighbours on the bar; the name stays for screen readers and in the tooltip
  const boton = el("button", { type: "button", id: "frases-abrir", className: "solo-icono" });
  const nombre = ligar(el("span", { className: "solo-lector" }), "textContent", "Phrases", "Frases");
  boton.innerHTML = icono("chat-text"); boton.append(nombre); // the icon is a constant house glyph
  ligar(boton, "title", "Say a fixed phrase: hello, thank you, help, follow me…", "Decir una frase fija: hola, gracias, ayuda, sígueme…");
  (o.barra ?? document.getElementById("barra-arriba") ?? document.body).appendChild(boton);
  const panel = crearDialogo({ id: "frases", titulo: () => tx("Phrases", "Frases"), tecla: "Backquote", accion: "frases", boton, alAbrir: () => { pintar(); primera()?.focus({ preventScroll: true }); } });
  panel.dialog.classList.add("comunicacion");
  panel.dialog.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  const estado = nota(""); estado.classList.add("estado"); estado.setAttribute("role", "status");
  const cuerpo = el("div", { className: "frases-lista" });
  cuerpo.setAttribute("role", "group");
  const primera = () => cuerpo.querySelector<HTMLButtonElement>("button");
  let grupo = "";
  function pintar(): void {
    const l = idiomaDe(idioma()), lista = frases.lista();
    const opciones = LISTA.grupos.filter((g) => lista.some((f) => f.grupo === g.id)).map((g) => ({ id: g.id, texto: g[l] }));
    estado.textContent = "";
    if (!opciones.length) {
      panel.cuerpo.replaceChildren(vacio("chat-text", tx("No phrases available.", "No hay frases disponibles.")));
      return;
    }
    function elegir(id: string): void {
      grupo = id; estado.textContent = "";
      cuerpo.setAttribute("aria-label", opciones.find((g) => g.id === id)!.texto);
      cuerpo.replaceChildren(...lista.filter((f) => f.grupo === id).map((f) => fila({
        icono: "hand-waving", nombre: f[l], va: true, datos: { id: f.id }, alPulsar: () => {
          const r = frases.decir(f.id);
          if (r.ok) panel.cerrar(); else estado.textContent = r.why;
        },
      })));
      panel.cuerpo.scrollTop = 0;
    }
    elegir(opciones.find((g) => g.id === grupo)?.id ?? opciones[0].id);
    panel.cuerpo.replaceChildren(pestanas({ rotulo: tx("Phrase groups", "Grupos de frases"), opciones, elegida: grupo, alElegir: elegir }).el, cuerpo, estado);
  }
  gancho.abrir = () => panel.alternar();
  // the language changed (the page sets <html lang>): redraw the list and the bubbles still on screen, resend nothing
  new MutationObserver(() => { frases.repintar(); if (panel.abierto) pintar(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return { abrir: () => panel.abrir(), cerrar: () => panel.cerrar(), abierto: () => panel.abierto };
}
