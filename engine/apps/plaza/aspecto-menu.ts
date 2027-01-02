// aspecto-menu (PZ3) — the wardrobe's list: a real HTML dialog (buttons in the DOM, focus on the first, ↑/↓ move, Esc closes) that lists the
// looks the server sent (`menu`) and asks for one (`cambiar`). Loaded the first time a wardrobe is opened (nothing is built, or fetched,
// before) and, closed, it costs nothing (principle 2). It only asks: the server decides the look.
import { RANGO } from "./capas.ts";
import { crearVentana, type Ventana } from "./ventana-base.ts";
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { pintarCerrar } from "./cerrar.ts";
import { teclado } from "./teclado.ts";

export type Menu = { cosa: string; nombre: string; opciones: string };
export type OpcionesMenu = { cambiar: (cosa: string, aspecto: string) => { ok: boolean; why?: string } | undefined };

/** «id=Name|id=Name» → [{ id, nombre }] (the server's text; a name never carries markup: it goes in as text). */
export const leerOpciones = (t: string): { id: string; nombre: string }[] =>
  t.split("|").flatMap((p) => { const i = p.indexOf("="); return i > 0 ? [{ id: p.slice(0, i), nombre: p.slice(i + 1) || p.slice(0, i) }] : []; });

export function montarMenu(o: OpcionesMenu) {
  let ventana: Ventana | null = null, lista: HTMLElement, titulo: HTMLElement, aviso: HTMLElement, abierto: Menu | null = null;
  const crear = () => {
    const v = crearVentana({ etiqueta: "section", id: "aspecto-menu", modal: false, capa: { id: "aspecto-menu", rango: RANGO.panel }, cerrar });
    const c = v.el;
    Object.assign(c.style, { position: "fixed", left: "50%", bottom: "max(12px, env(safe-area-inset-bottom))", transform: "translateX(-50%)", width: "min(420px, calc(100vw - 16px))", maxHeight: "70vh", overflowY: "auto", boxSizing: "border-box", padding: "12px", borderRadius: "12px", background: "rgba(20,26,34,.96)", color: "#e8eef5", border: "1px solid #2e3947", zIndex: "40", font: "calc(16px * var(--escala-texto, 1)) system-ui, sans-serif" });
    const cab = document.createElement("div"); Object.assign(cab.style, { display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" });
    titulo = document.createElement("h2"); Object.assign(titulo.style, { margin: "0", fontSize: "calc(18px * var(--escala-texto, 1))", flex: "1" });
    const x = document.createElement("button"); x.type = "button"; pintarCerrar(x); x.addEventListener("click", cerrar);
    cab.append(titulo, x);
    lista = document.createElement("div"); lista.setAttribute("role", "group"); Object.assign(lista.style, { display: "flex", flexDirection: "column", gap: "6px" });
    aviso = document.createElement("div"); aviso.setAttribute("role", "status"); Object.assign(aviso.style, { color: "#ffb4a8", fontSize: "calc(13px * var(--escala-texto, 1))", minHeight: "1.2em", marginTop: "6px" });
    c.append(cab, lista, aviso);
    ventana = v;
  };
  const boton = (texto: string, id: string) => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = texto; b.dataset.aspecto = id;
    Object.assign(b.style, { padding: "12px 10px", fontSize: "calc(16px * var(--escala-texto, 1))", borderRadius: "8px", border: "1px solid #2e3947", background: "#232c38", color: "#e8eef5", cursor: "pointer", textAlign: "left" });
    b.addEventListener("click", () => {
      if (!abierto) return;
      const r = o.cambiar(abierto.cosa, id);
      if (r && !r.ok) { aviso.textContent = r.why ?? ""; return; }
      cerrar();
    });
    return b;
  };
  function pintar() {
    if (!abierto || !ventana) return;
    titulo.textContent = abierto.nombre;
    ventana.el.setAttribute("aria-label", abierto.nombre);
    lista.replaceChildren(...leerOpciones(abierto.opciones).map((a) => boton(a.nombre, a.id)), boton(tx("My own avatar", "Mi propio avatar"), "propio"));
  }
  function cerrar() { abierto = null; ventana?.ocultar(); }
  function abrir(m: Menu) {
    if (!ventana) crear();
    abierto = m; aviso.textContent = "";
    ventana!.mostrar();
    pintar();
    (lista.firstElementChild as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }
  alCambiarIdioma(() => pintar());
  teclado.escuchar({ id: "aspecto-menu", capa: RANGO.panel, propio: true, enCampo: true, pulsar: (e) => {
    if (!abierto || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code !== "ArrowDown" && e.code !== "ArrowUp") return;
    const bs = [...lista.querySelectorAll("button")] as HTMLButtonElement[], i = bs.indexOf(document.activeElement as HTMLButtonElement);
    if (!bs.length) return;
    e.preventDefault();
    bs[(i + (e.code === "ArrowDown" ? 1 : -1) + bs.length) % bs.length]!.focus({ preventScroll: true });
  } });
  return { abrir, cerrar, rechazo: (t: string) => { if (abierto) aviso.textContent = t; } };
}
