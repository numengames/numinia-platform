// espacios — the page part (Y50b): a small card with MY space (its name, whether it is private, how full it is), the people on
// its guest list and the «Enter» button. It only asks features/espacios (`entrar`); the server decides who may enter and where
// you stand. Names (the space's, the guests') are untrusted text: set with textContent, never as HTML. The card is a lazy
// chunk: main.ts fetches it the first time the server says a space is yours, so a world without spaces never downloads it.
import type { Espacio } from "../../features/espacios/client.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { boton, nota, parrafo } from "./piezas.ts";
import { capa, RANGO } from "./capas.ts";

type Res = { ok: true } | { ok: false; why: string };
export type ControlEspacios = {
  mio(): { id: string; nombre: string; espacio: Espacio | null; invitados: string[] };
  entrar(id: string): Res;
  ultimoAviso(): string;
  ultimoRechazo(): string;
  alCambiar(fn: (que: string) => void): () => void;
};

const CSS = `/* i18n-ok: CSS, not text */
#espacios-panel { position: fixed; right: 16px; bottom: 96px; z-index: 6; width: min(300px, 100vw - 32px); max-height: calc(100dvh - 240px); overflow: auto; }
#espacios-panel summary { cursor: pointer; font-weight: 600; min-height: var(--n-control); line-height: 1.4; }
html[data-aparato="movil-horizontal"] #espacios-panel { right: calc(var(--sr) + 224px); bottom: 80px; max-height: calc(100dvh - var(--st) - 160px); }
#espacios-panel ul { padding: 0; margin: var(--n-e2) 0; list-style: none; max-height: 24dvh; overflow-y: auto; overscroll-behavior: contain; }
@media (min-width: 1000px) { body:has(#dados-torre:not([hidden])) #espacios-panel { left: 16px; right: auto; } }
#espacios-panel li { padding: var(--n-e1) 0; border-bottom: 1px solid var(--n-linea); }
#espacios-panel .estado:empty { display: none; }
`;

/** The facts the card shows, as plain text: the title, the line under it and the guest line. Pure (tested without a page). */
export function lineas(m: { id: string; nombre: string; espacio: Espacio | null }, invitados: readonly string[]): { titulo: string; estado: string; invitados: string } {
  const nombre = m.nombre || m.id, e = m.espacio;
  return {
    titulo: tx(`My space: ${nombre}`, `Mi espacio: ${nombre}`),
    estado: e ? `${e.estado === "privado" ? tx("Private", "Privado") : tx("Open", "Abierto")} · ${tx(`${e.cosas} of ${e.tope} things`, `${e.cosas} de ${e.tope} cosas`)}` : tx("Private · walk closer to see what is in it", "Privado · acércate para ver lo que hay"),
    invitados: invitados.length ? tx(`Guests (${invitados.length}):`, `Invitados (${invitados.length}):`) : tx("No guests yet. In the chat: /espacio invitar <person>.", "Sin invitados todavía. En el chat: /espacio invitar <persona>."),
  };
}

export function montarEspacios(o: { espacios: ControlEspacios }): { raiz: HTMLElement; refrescar(): void } {
  const { espacios } = o;
  if (!document.getElementById("espacios-css")) { const st = document.createElement("style"); st.id = "espacios-css"; st.textContent = CSS; document.head.append(st); }
  const raiz = document.createElement("details");
  raiz.id = "espacios-panel"; raiz.hidden = true; raiz.open = true;
  const titulo = document.createElement("summary");
  const estado = parrafo(""), quienes = nota("");
  const lista = document.createElement("ul");
  const entrar = boton("", { tipo: "primario" }); entrar.id = "espacios-entrar";
  const aviso = nota(""); aviso.classList.add("estado"); aviso.setAttribute("role", "status");
  raiz.addEventListener("keydown", (ev) => { if (ev.key === " ") ev.stopPropagation(); });
  capa({ id: raiz.id, rango: RANGO.menu, pasajera: true,
    abierta: () => !raiz.hidden && raiz.open && raiz.contains(document.activeElement),
    cerrar: () => { raiz.open = false; titulo.focus(); } });
  raiz.append(titulo, estado, entrar, aviso, quienes, lista);
  document.body.append(raiz);
  entrar.addEventListener("click", () => {
    const { id } = espacios.mio();
    if (!id) return;
    const r = espacios.entrar(id);
    if (!r.ok) { aviso.textContent = r.why; aviso.scrollIntoView({ block: "nearest" }); }
  });
  const refrescar = (): void => {
    const m = espacios.mio(), invitados = m.invitados;
    raiz.hidden = !m.id;
    if (!m.id) { aviso.textContent = ""; return; }
    const l = lineas(m, invitados);
    titulo.textContent = l.titulo; estado.textContent = l.estado; quienes.textContent = l.invitados;
    lista.replaceChildren(...invitados.map((n) => { const li = document.createElement("li"); li.textContent = n; return li; }));
    entrar.textContent = tx("Enter my space", "Entrar en mi espacio");
  };
  espacios.alCambiar((que) => {
    if (que === "aviso" || que === "concedido") aviso.textContent = espacios.ultimoAviso();
    else if (que === "rechazado") aviso.textContent = espacios.ultimoRechazo();
    refrescar();
  });
  alCambiarIdioma(refrescar);
  refrescar();
  return { raiz, refrescar };
}
