// barra-cintas-ui: «Edit bars» on a desktop. Move any bar by its grip (drag, or arrow keys), separate the two rows, and keep extra bars of
// accesses, horizontal or vertical. Kept in this browser (barra-cintas.ts). Styles are its own: the frame's stylesheet is not touched.
import type { Action } from "../../packages/feature/src/index.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts";
import { nombreClaro } from "./barra-foto.ts";
import { capa, RANGO } from "./capas.ts";
import { anclar, desanclar, girar, leerCintas, MAX_EXTRAS, mover, nuevaCinta, porDefectoCintas, quitarCinta, titular } from "./barra-cintas.ts";
import type { Cintas, Sitio } from "./barra-cintas.ts";
import { ic } from "./piezas.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { anunciar } from "./paneles.ts";
import { MUNDO, teclado } from "./teclado.ts";

const CLAVE = "numinia-motor:cintas";
const ESTILO = `
#barra-huecos button.bc-editar{position:absolute;right:5px;bottom:calc(100% + var(--n-e2))}
#barra-huecos button.bc-editar::before{content:"";position:absolute;inset:100% 0 auto;height:var(--n-e4)}
body:has(#habilidades:not([hidden])) #barra-huecos:has(.bh-fila[data-fila="1"]:is([hidden],.bc-suelta)) .bc-editar{right:auto;left:calc(100% + var(--n-e2));bottom:5px}
body:has(#habilidades:not([hidden])) #barra-huecos button.bc-editar::before{inset:0 100% 0 auto;width:var(--n-e4);height:auto}
#barra-huecos:has(.bh-fila[data-fila="1"]:not([hidden],.bc-suelta)) .bc-editar::before{display:none}
#barra-huecos:has(.bh-fila[data-fila="1"]:not([hidden],.bc-suelta)) .bc-editar{top:5px;bottom:auto}
@media (hover:hover){#barra-huecos:not(.bc-editando,:has(:is(.bh-mas,.bc-editar):is(:hover,:focus-visible))):has(.bh-fila[data-fila="1"]:is([hidden],.bc-suelta)) .bc-editar{opacity:0;pointer-events:none}}
:is(#barra-huecos,.bc-cinta) button.bc-asa{cursor:move;touch-action:none}
:is(#barra-huecos,.bc-cinta):not(.bc-editando) .bc-asa{display:none}
#barra-huecos.bc-editando > .bc-asa{position:absolute;left:5px;bottom:5px}
#acciones > #barra-huecos.bc-editando{padding-left:calc(5px + var(--bh) + var(--n-e1))}
.bc-cinta{position:fixed;z-index:58;display:flex;gap:var(--n-e1);padding:5px;max-height:80vh;max-width:96vw;overflow:auto}
.bc-cinta.vertical{flex-direction:column}
.bc-panel{--arriba:calc(16px + var(--sitio-hud-personaje,105px));--abajo:calc(16px + var(--sitio-hud-acciones,72px));
  position:fixed;z-index:60;inset:var(--arriba) auto var(--abajo) var(--n-e4);margin-block:auto;box-sizing:border-box;width:300px;height:fit-content;
  max-height:calc(100dvh - var(--arriba) - var(--abajo));overflow:auto;display:flex;flex-direction:column;gap:var(--n-e2);padding:var(--n-e3);
  border-radius:var(--n-r-marco);background:var(--n-sup);color:var(--n-texto);border:1px solid var(--n-contorno);box-shadow:var(--n-sombra)}
.bc-panel > *{box-sizing:border-box;flex:none;min-width:0;margin:0}
.bc-panel[hidden],.bc-cinta[hidden]{display:none}
#barra-huecos .bh-fila.bc-suelta{position:fixed;z-index:58;padding:5px}
`;

export type OpcionesCintas = {
  raiz: HTMLElement; fila2: HTMLElement;
  /** Every access the person may pin (ids unique). */
  catalogo: () => readonly Action[];
  iconoDe: (id: string) => string;
  /** false: the world took it away or it is not possible now. */
  posible: (a: Action) => boolean;
  segunda: () => boolean;
  ponerSegunda: (si: boolean) => void;
};

function el<K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase = "", texto = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(etiqueta);
  e.className = clase || (etiqueta === "button" ? "lb-btn" : etiqueta === "select" || etiqueta === "input" ? "lb-campo" : etiqueta === "p" ? "lb-p" : "");
  if (texto) e.textContent = texto;
  if (etiqueta === "button") {
    const b = e as HTMLButtonElement;
    b.type = "button";
    b.addEventListener("keydown", (ev) => { if (teclaDeBoton(ev)) ev.stopPropagation(); });
  }
  e.addEventListener("pointerdown", (ev) => ev.stopPropagation()); // not a joystick touch
  return e;
}

const nombreDe = (a: Action): string => nombreClaro(a.id, a.label, tx("en", "es") === "en");

let enPagina: { filas(): { titulo: string; vertical: boolean }[]; girar(i: number): void; editar(): void } | null = null;
/** The bars this page mounted, for «Edit interface» (edicion-libro.ts); null before they are. */
export const cintasDePagina = (): typeof enPagina => enPagina;

export function montarCintas(o: OpcionesCintas): { pintar(): void } {
  const estilo = document.createElement("style"); estilo.textContent = ESTILO; document.head.append(estilo);
  let c: Cintas = porDefectoCintas(), editando = false, elegida = 0, firma = "";
  try { c = leerCintas(localStorage.getItem(CLAVE)); } catch { /* private window: this visit only */ }
  const guardar = (n: Cintas, refreshPanel = true): void => { c = n; try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch { /* not kept */ } rehacer(refreshPanel); };

  /** Put a fixed element at a place; a transformed or blurred ancestor shifts fixed children, so the shift is measured and undone. */
  const colocar = (e: HTMLElement, s: Sitio): void => {
    e.style.position = "fixed"; e.style.right = "auto"; e.style.bottom = "auto"; e.style.margin = "0";
    const x = s.x * Math.max(0, innerWidth - e.offsetWidth), y = s.y * Math.max(0, innerHeight - e.offsetHeight);
    e.style.left = `${x}px`; e.style.top = `${y}px`;
    const r = e.getBoundingClientRect(); if (r.width) { e.style.left = `${x - (r.left - x)}px`; e.style.top = `${y - (r.top - y)}px`; }
  };
  const soltar = (e: HTMLElement): void => { for (const p of ["position", "left", "top", "right", "bottom", "margin"]) e.style.removeProperty(p); };
  const sitioDe = (e: HTMLElement): Sitio => { const r = e.getBoundingClientRect(); return { x: r.left / Math.max(1, innerWidth - r.width), y: r.top / Math.max(1, innerHeight - r.height) }; };

  const cintaDe = new Map<number, HTMLElement>(); // bar number → the element that moves
  const asa = (n: number): HTMLButtonElement => {
    const b = el("button", "bc-asa"); b.dataset.cinta = String(n); b.append(ic("arrows-out-cardinal", 22));
    b.setAttribute("aria-label", tx("Move bar", "Mover barra"));
    let desde: { dx: number; dy: number } | null = null;
    b.addEventListener("pointerdown", (e) => { const m = cintaDe.get(n); if (!m) return; const r = m.getBoundingClientRect(); desde = { dx: e.clientX - r.left, dy: e.clientY - r.top }; b.setPointerCapture(e.pointerId); e.preventDefault(); });
    b.addEventListener("pointermove", (e) => { const m = cintaDe.get(n); if (!desde || !m) return; colocar(m, { x: Math.max(0, Math.min(1, (e.clientX - desde.dx) / Math.max(1, innerWidth - m.offsetWidth))), y: Math.max(0, Math.min(1, (e.clientY - desde.dy) / Math.max(1, innerHeight - m.offsetHeight))) }); });
    const fin = (): void => { const m = cintaDe.get(n); if (!desde || !m) return; desde = null; guardar(mover(c, n, sitioDe(m))); };
    b.addEventListener("pointerup", fin); b.addEventListener("pointercancel", fin);
    return b;
  };
  // arrow keys on a focused grip move its bar, and must not walk the avatar
  teclado.escuchar({ id: "barra-cintas", capa: MUNDO, captura: true, prioridad: 10, pulsar: (e) => {
    const t = e.target as HTMLElement | null, d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.code];
    const m = t?.classList?.contains("bc-asa") ? cintaDe.get(Number(t.dataset.cinta)) : undefined;
    if (!d || !m) return false;
    e.preventDefault();
    const n = Number(t!.dataset.cinta), s = sitioDe(m), paso = e.shiftKey ? 0.05 : 0.01;
    guardar(mover(c, n, { x: s.x + d[0] * paso, y: s.y + d[1] * paso }));
    (document.querySelector(`.bc-asa[data-cinta="${n}"]`) as HTMLElement | null)?.focus();
    return true;
  } });

  const editar = el("button", "bc-editar"); editar.append(ic("gear", 22));
  const asaPrincipal = asa(0), asaSegunda = asa(1);
  o.raiz.append(asaPrincipal, editar); o.fila2.prepend(asaSegunda);
  let firstControl: HTMLButtonElement;
  editar.addEventListener("click", () => { editando = !editando; rehacer(); if (editando) firstControl.focus(); });

  const panel = el("div", "bc-panel"); panel.setAttribute("role", "group"); panel.hidden = true; document.body.append(panel);
  // Escape, «back» and B close the editor through the page's one router (capas.ts)
  capa({ id: "barra-cintas", rango: RANGO.panel, el: () => panel, abierta: () => editando && panel.style.visibility !== "hidden",
    cerrar: () => {
      const active = document.activeElement;
      const restore = panel.contains(active) || active === asaPrincipal || active === asaSegunda || extras.some((x) => x.contains(active));
      editando = false; rehacer(); if (restore) editar.focus();
    } });
  let extras: HTMLElement[] = [];

  const boton = (texto: string, fn: () => void): HTMLButtonElement => { const b = el("button", "", texto); b.addEventListener("click", fn); return b; };
  const opciones = (etiqueta: string, filas: readonly (readonly [string, string])[], valor: string, fn: (v: string) => void): HTMLSelectElement => {
    const s = el("select"); s.setAttribute("aria-label", etiqueta);
    for (const [v, t] of filas) { const op = document.createElement("option"); op.value = v; op.textContent = t; s.append(op); }
    s.value = valor; s.addEventListener("change", () => fn(s.value)); return s;
  };

  /** The one key editor is Settings → Controls: open it there, on the first slot's key. */
  function openSlotKeys(): void {
    const dialog = document.getElementById("ajustes") as HTMLDialogElement | null, gear = document.getElementById("ajustes-abrir");
    if (!dialog || !gear) return;
    if (!dialog.open) gear.click(); // the gear toggles: never press it on an open window
    let tries = 50; // the window may still be downloading
    const reveal = (): void => {
      const heading = document.getElementById(dialog.dataset.modo === "acordeon" ? "ajustes-cab-controles" : "ajustes-tab-controles");
      if (!dialog.open || !heading) { if (--tries > 0) setTimeout(reveal, 100); return; }
      if (heading.getAttribute("aria-expanded") !== "true") heading.click();
      dialog.querySelector<HTMLElement>('[data-accion="barra1"] .suya-boton')?.focus();
    };
    reveal();
  }

  function pintarPanel(): void {
    const foco = panel.contains(document.activeElement) ? [...panel.children].indexOf(document.activeElement as Element) : -1;
    panel.hidden = !editando; panel.replaceChildren(); if (!editando) return;
    panel.setAttribute("aria-label", tx("Edit bars", "Editar barras"));
    elegida = Math.max(0, Math.min(elegida, c.extras.length - 1));
    const e = c.extras[elegida];
    firstControl = boton(c.separadas ? tx("Join rows", "Reunir filas") : tx("Separate rows", "Separar filas"), () => {
      if (!c.separadas && !o.segunda()) o.ponerSegunda(true);
      guardar({ ...c, separadas: !c.separadas, segunda: c.segunda ?? { x: 0.5, y: 0.75 } });
    });
    panel.append(
      el("b", "", tx("Edit bars", "Editar barras")),
      el("p", "", tx("Drag a bar by its grip, or focus the grip and use the arrow keys.", "Arrastra una barra por su asa, o enfoca el asa y usa las flechas.")),
      firstControl,
    );
    const nueva = boton(tx("New bar", "Nueva barra"), () => { elegida = c.extras.length; guardar(nuevaCinta(c, tx(`Bar ${c.extras.length + 2}`, `Barra ${c.extras.length + 2}`))); });
    nueva.disabled = c.extras.length >= MAX_EXTRAS; panel.append(nueva);
    if (e) {
      const nombre = el("input"); nombre.value = e.titulo; nombre.maxLength = 25; nombre.setAttribute("aria-label", tx("Bar name", "Nombre de la barra"));
      const selector = opciones(tx("Bar", "Barra"), c.extras.map((x, i) => [String(i), x.titulo] as const), String(elegida), (v) => { elegida = Number(v); pintarPanel(); });
      // Blur can be the first half of a click. Keep the next control mounted.
      nombre.addEventListener("change", () => {
        guardar(titular(c, elegida, nombre.value), false);
        nombre.value = c.extras[elegida].titulo;
        selector.children[elegida].textContent = nombre.value;
      });
      const libres = o.catalogo().filter((a) => !e.ids.includes(a.id)).map((a) => [a.id, nombreDe(a)] as const);
      panel.append(
        selector,
        nombre,
        boton(e.vertical ? tx("Make horizontal", "Poner horizontal") : tx("Make vertical", "Poner vertical"), () => guardar(girar(c, elegida))),
        opciones(tx("Add access", "Añadir acceso"), [["", tx("Add access…", "Añadir acceso…")], ...libres], "", (v) => { if (v) guardar(anclar(c, elegida, v)); }),
        boton(tx("Remove bar", "Quitar barra"), () => guardar(quitarCinta(c, elegida))),
      );
    }
    panel.append(
      boton(tx("Change slot keys (Settings)", "Cambiar teclas de los huecos (Ajustes)"), openSlotKeys),
      boton(tx("Reset bars (slots are kept)", "Restablecer barras (los huecos se quedan)"), () => guardar(porDefectoCintas())),
      boton(tx("Done", "Listo"), () => { editando = false; rehacer(); editar.focus(); }),
    );
    if (foco >= 0) {
      const target = panel.children[foco] as HTMLButtonElement | undefined;
      (target && !target.disabled ? target : firstControl).focus();
    }
  }

  function pintarExtras(): void {
    for (const x of extras) x.remove();
    const todos = o.catalogo();
    extras = c.extras.map((x, i) => {
      const barra = el("div", `bc-cinta${x.vertical ? " vertical" : ""}${editando ? " bc-editando" : ""}`);
      barra.setAttribute("role", "toolbar"); barra.setAttribute("aria-label", x.titulo); barra.setAttribute("aria-orientation", x.vertical ? "vertical" : "horizontal");
      barra.append(asa(i + 2));
      for (const id of x.ids) {
        const a = todos.find((y) => y.id === id); if (!a) continue; // another world's access: kept, not drawn
        const b = el("button", "bc-acceso");
        b.append(ic(o.iconoDe(id), 22));
        const nombre = editando ? tx(`Remove ${nombreDe(a)}`, `Quitar ${nombreDe(a)}`) : nombreDe(a);
        b.setAttribute("aria-label", nombre); b.title = nombre; b.setAttribute("aria-disabled", String(!editando && !o.posible(a)));
        b.addEventListener("click", (ev) => {
          if (editando) { guardar(desanclar(c, i, id)); return; }
          if (ev.detail) b.blur(); // same rule as the slots: a pointer click is not a place to return to
          if (o.posible(a)) for (const y of todos.filter((z) => z.id === id)) y.run();
          else anunciar(tx(`${nombreDe(a)}: not possible now.`, `${nombreDe(a)}: ahora no se puede.`));
        });
        barra.append(b);
      }
      barra.hidden = !editando && !x.ids.length;
      document.body.append(barra); cintaDe.set(i + 2, barra);
      if (!barra.hidden) colocar(barra, x.sitio ?? { x: 0.9, y: 0.5 });
      return barra;
    });
  }

  function situarFilas(): void {
    cintaDe.set(0, o.raiz); cintaDe.set(1, o.fila2);
    const suelta = c.separadas && !o.fila2.hidden;
    o.fila2.classList.toggle("bc-suelta", suelta);
    asaSegunda.hidden = !suelta;
    if (c.principal) colocar(o.raiz, c.principal); else soltar(o.raiz);
    if (suelta) colocar(o.fila2, c.segunda ?? { x: 0.5, y: 0.75 }); else soltar(o.fila2);
  }

  function rehacer(refreshPanel = true): void {
    o.raiz.classList.toggle("bc-editando", editando);
    const rotulo = editando ? tx("Finish editing the bars", "Terminar de editar las barras") : tx("Edit bars", "Editar barras");
    editar.setAttribute("aria-pressed", String(editando)); editar.setAttribute("aria-label", rotulo); editar.title = rotulo;
    for (const b of [asaPrincipal, asaSegunda]) { b.setAttribute("aria-label", tx("Move bar", "Mover barra")); b.title = tx("Move bar", "Mover barra"); }
    cintaDe.clear(); situarFilas(); pintarExtras(); if (refreshPanel) pintarPanel(); firma = estado(); ver();
  }
  const estado = (): string => JSON.stringify([o.fila2.hidden, o.raiz.offsetWidth, o.raiz.offsetHeight, innerWidth, innerHeight, o.catalogo().map(o.posible)]);
  /** The extra bars and the editor hide with the action bar (photo, building, a conversation, a world that hides the HUD). */
  const ver = (): void => {
    const fuera = o.raiz.checkVisibility?.({ visibilityProperty: true }) === false;
    for (const x of extras) x.style.visibility = fuera ? "hidden" : "";
    panel.style.visibility = fuera ? "hidden" : "";
  };
  alCambiarIdioma(() => rehacer());
  // A changing action or viewport must not discard a name being typed.
  const pintar = (): void => { if (estado() !== firma) rehacer(false); };
  cadaVisible(() => { if (estado() !== firma) rehacer(false); else ver(); }, 500);
  rehacer();
  enPagina = { filas: () => c.extras.map((x) => ({ titulo: x.titulo, vertical: !!x.vertical })), girar: (i) => guardar(girar(c, i)), editar: () => { editando = true; rehacer(); firstControl.focus(); } };
  return { pintar };
}
