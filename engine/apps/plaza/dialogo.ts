// J5 on the page: the conversation box. The person's name, what they say, the answers as real buttons (Tab, Enter,
// a tap, the use key or a digit) and «Adiós» (Esc). On short non-verdict lines focus moves to the first answer so a keyboard or
// a screen reader lands in it; the line itself reaches screen readers once, through the engine's announcements (the
// polite #avisos region, V1), so the box does not repeat it. It only asks: features/misiones decides on the server.
// 2026-12-07: when the person OFFERS a quest the box becomes the quest's card: «New quest» and its title, what they tell
// you, what you have to do, what you will get, and the answers (Accept / Not now) at its foot. It never opens the book.
// UI 0.200: on a computer both conversations and offers use the same side card under the portrait (dialogo-lateral.css).
// It does not follow the speaker. It is grabbed by its head (the name, the quest's «New adventure»
// zone; never a button) and stays where the player drops it (`numinia.panel.dialogo`, fractions: arrastrar.ts), else in the
// world's spot if the world fixed one; a double click on the head brings it back to its default place. Phones keep their sheet.
// 0.200.2: the card is short. An offer shows its title, one sentence and its answers; the steps and the rest unfold on
// request («See the steps»), and an offer heard before is not told again. The engine's voice says each line once (dialogo-puerta.ts).
// Every conversation has «Listen»: the voice reads the box aloud, a light runs over the word being said, and its bar
// (play/pause, where it is, speed, X) rises into the box itself (lector.ts, its own chunk, loaded on the first «Listen»).
import { RANGO, capa } from "./capas.ts";
import { teclas } from "./teclas.ts";
import { hacerArrastrable } from "./arrastrar.ts";
import { flotante } from "./paneles.ts";
import { pintarCerrar } from "./cerrar.ts";
import { escribiendo, construyendo } from "./interactuar.ts";
import { perfil } from "./perfil-aparato.ts";
import { icono } from "./iconos.ts";
import { recompensasDe } from "./misiones.ts";
import { boton, datos, fila, grupo, parrafo, tecla as piezaTecla } from "./piezas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { esMovil } from "../../packages/client/src/movil.ts"; // a phone names no key: answers without a digit
import type { Lector, EstadoLector } from "./lector.ts";
import { el } from "./dom.ts";
import { cargarLector } from "./lector-puerta.ts";
import { montarTeclaQ, esJuez, enfocarCaja } from "./tecla-q.ts";
import { retenerTab } from "./ajustes-foco.ts";
import { palabras, sinEcos, yaDicho } from "./dialogo-texto.ts";
export { montarTeclaQ };
export { yaDicho };
export { partir } from "./dialogo-texto.ts";

type Res = { ok: true } | { ok: false; why: string };
type Oferta = { mision: string; titulo: string; resumen: string; objetivos: string[]; premios: string };
type Dialogo = { pnj: string; nombre: string; oficio?: string; texto: string; opciones: string[]; oferta?: Oferta };
type Ctl = { dialogo(): Dialogo | null; elegir(n: number): Res; adios(): Res; estado: { ultimoRechazo: string }; alCambiar(fn: (que: "libro" | "dialogo" | "nota") => void): unknown };
type Vista = { renderer: { domElement: HTMLElement }; cam?: { modo?(): string } };
/** What main.ts hands over for the box that lives on the page (with it, the box can be dragged). `donde` is not read: since
 * UI 0.200 the box sits at the side instead of beside the speaker. */
type Anclaje = { donde(pnj: string): { x: number; y: number } | null };

/** The browser can speak (the «Listen» button shows only then). */
const hayVoz = (): boolean => typeof globalThis.speechSynthesis !== "undefined" && typeof globalThis.SpeechSynthesisUtterance !== "undefined";
/** «· <1 min» / «· ~2 min»: what listening to `texto` takes at 1× (180 words a minute). */
export const minutosDe = (texto: string): string => {
  const m = (texto.trim() ? texto.trim().split(/\s+/).length : 0) / 180;
  return m < 1 ? "· <1 min" : `· ~${Math.round(m)} min`;
};

export function montarDialogo(c: Ctl, caja: HTMLElement, view: Vista, ancla?: Anclaje, teclaQ = true) {
  const nombre = el("h2"), texto = el("p", { className: "texto" }), resto = el("p", { className: "texto dlg-resto" }), opciones = el("div", { className: "opciones" });
  const estado = el("p", { className: "estado" }), adios = el("button", { className: "adios" });
  // the quest's head: «New adventure» and its title (only when the person offers one)
  const cabMision = el("div", { className: "dlg-mision" }), etiqueta = el("span", { className: "lb-etiqueta" }), titulo = el("h3", { className: "lb-titulo" });
  cabMision.append(etiqueta, titulo); cabMision.hidden = true;
  // «Listen» and the place its bar rises into
  const escuchar = el("div", { className: "dlg-escuchar" }), leer = el("button", { className: "lb-btn dlg-leer" }), barra = el("div");
  leer.type = "button"; barra.hidden = true;
  escuchar.append(leer, barra); escuchar.hidden = !hayVoz();
  // what is read: the person's words and, for a quest, what to do and what you get. The card opens with the short of it; `ver` unfolds the rest
  const lectura = el("div", { className: "dlg-lectura" }), detalle = el("div", { className: "dlg-detalle" }), ver = el("button", { className: "lb-btn lb-silencioso dlg-ver" });
  ver.type = "button"; ver.hidden = detalle.hidden = resto.hidden = true;
  lectura.append(texto, resto, detalle);
  nombre.id = "dialogo-nombre";
  adios.type = "button"; pintarCerrar(adios); // 11-11: the same X + Close + Esc as every panel
  caja.setAttribute("role", "dialog"); caja.setAttribute("aria-labelledby", "dialogo-nombre");
  const cab = el("header", { className: "dlg-cab" }), cuerpo = el("div", { className: "dlg-cuerpo" });
  cab.append(nombre, adios); cuerpo.append(cabMision, lectura, ver);
  caja.append(cab, cuerpo, opciones, escuchar, estado);
  const desplegar = (todo: boolean): void => {
    const pasos = detalle.querySelectorAll?.("li").length ?? 0;
    resto.hidden = !todo || !resto.textContent; detalle.hidden = !todo || !detalle.children.length;
    ver.setAttribute("aria-expanded", String(todo));
    ver.textContent = todo ? tx("Show less", "Ver menos") : pasos ? tx(`See the steps · ${pasos}`, `Ver los pasos · ${pasos}`) : tx("Read more", "Leer más");
  };
  ver.addEventListener("click", () => { const abrir = !!detalle.hidden && !!resto.hidden; if (!abrir) callarLector(); desplegar(abrir); });
  caja.addEventListener("pointerdown", (ev) => ev.stopPropagation()); // a tap here is not a joystick touch
  adios.addEventListener("click", () => c.adios());

  // ---- the reader (lazy: its code and look come on the first «Listen») ----
  let lector: Lector | null = null, cargando = false;
  const pintarLeer = (e: EstadoLector = "parado"): void => {
    escuchar.hidden = !hayVoz() || !lectura.textContent?.trim();
    const foco = e === "parado" ? barra.contains(document.activeElement) : document.activeElement === leer;
    leer.hidden = e !== "parado";
    if (foco) (leer.hidden ? barra.querySelector<HTMLButtonElement>(".lec-play") : leer)?.focus(); // while it reads, its bar stands where the button was
    const t = tx("Listen", "Escuchar"), a = c.dialogo()?.oferta ? tx("Listen to the adventure", "Escuchar la aventura") : tx("Listen to what they say", "Escuchar lo que dice");
    // a house glyph and our own words only: nothing from the wire goes through innerHTML
    leer.innerHTML = `${icono("play-fill", 16)}<span>${t}</span><span class="lb-cuenta dlg-min">${minutosDe(lectura.textContent ?? "")}</span>`;
    leer.setAttribute("aria-label", a); leer.title = a;
  };
  leer.addEventListener("click", () => {
    if (cargando) return;
    estado.textContent = "";
    if (!ver.hidden) desplegar(true);
    if (lector) { lector.alternar(); return; }
    const alFallar = () => avisar(tx("Cannot play the voice. Try again.", "No se oye la voz. Prueba otra vez."));
    cargando = true;
    cargarLector().then((m) => {
      if (!cargando) return;
      cargando = false;
      lector = m.crearLector({ zona: lectura, barra, titulo: () => c.dialogo()?.nombre ?? "", alCambiar: pintarLeer, alFallar });
      if (lector) lector.alternar(); else alFallar();
    }).catch(() => { if (cargando) alFallar(); cargando = false; });
  });
  const callarLector = (): void => { cargando = false; lector?.parar(); };

  let mostrado = "", rechazoVisto = "", volver: HTMLElement | null = null;
  let espera: ReturnType<typeof setTimeout> | undefined;
  estado.setAttribute("role", "status");
  const avisar = (t: string) => {
    estado.textContent = t;
    estado.scrollIntoView?.({ block: "nearest" });
  };
  const elegir = (n: number): Res => {
    const r = c.elegir(n);
    if (!r.ok) { if (!espera) avisar(r.why); return r; }
    estado.textContent = "";
    clearTimeout(espera);
    // The client lets another answer through after five seconds. Never send it automatically.
    espera = setTimeout(() => {
      espera = undefined;
      avisar(tx("No reply. Try again or close the conversation.", "No hay respuesta. Prueba otra vez o cierra la conversación."));
    }, 5000);
    return r;
  };
  const dichas = new Set<string>(); // the offers this person already made: the second time the card does not tell them again
  // its side-card look, apart from the start's CSS (a plain test runner has no stylesheet loader: nothing to do there)
  import("./dialogo-lateral.css").catch(() => {});
  // the head is the handle: the person's name and the quest's head. Only on the page, and only on a computer.
  const mover = ancla ? hacerArrastrable(caja, [nombre, cabMision], "numinia.panel.dialogo", flotante) : null;
  const pintar = () => {
    clearTimeout(espera); espera = undefined;
    const d = c.dialogo();
    if (!d) {
      callarLector();
      const dentro = caja.contains(document.activeElement);
      caja.hidden = true;
      if (dentro) volver?.focus({ preventScroll: true });
      volver = null; mostrado = "";
      return;
    }
    if (caja.hidden) volver = document.activeElement as HTMLElement | null;
    const firma = JSON.stringify(d);
    if (firma === mostrado) {
      // Outside an offer the adventure note already shows server refusals. An offer hides that note.
      if (d.oferta && rechazoVisto !== c.estado.ultimoRechazo) avisar(c.estado.ultimoRechazo);
      rechazoVisto = c.estado.ultimoRechazo;
      return;
    }
    rechazoVisto = c.estado.ultimoRechazo;
    mostrado = firma;
    callarLector(); // a new line: the voice of the old one stops
    estado.textContent = "";
    nombre.textContent = d.nombre;
    if (d.oficio) { // U14 (4): the person's trade next to the name, smaller (a screen reader hears «Cosimo, Carpintero»)
      const coma = document.createElement("span"), oficio = document.createElement("span");
      coma.className = "solo-lector"; coma.textContent = ", ";
      oficio.className = "oficio"; oficio.textContent = d.oficio;
      nombre.append(coma, oficio);
    }
    const o = d.oferta, [corto, mas] = palabras(d, esJuez(d));
    const clave = JSON.stringify([d.pnj, o?.mision, corto, mas]), repetida = !!o && dichas.has(clave);
    if (o) dichas.add(clave);
    texto.textContent = repetida ? "" : corto; texto.hidden = !texto.textContent;
    resto.textContent = repetida ? [corto, mas].filter(Boolean).join(" ") : mas;
    if (o) caja.dataset.ficha = "mision"; else delete caja.dataset.ficha;
    cabMision.hidden = !o;
    if (!o) detalle.replaceChildren();
    else {
      etiqueta.textContent = tx("New adventure", "Aventura nueva");
      titulo.textContent = o.titulo;
      const dicho = [o.titulo, [corto, mas].join(" ")];
      const objetivos: string[] = [];
      for (const t of o.objetivos) {
        const nuevo = sinEcos(t, [...dicho, ...objetivos].join("\n"));
        if (nuevo) objetivos.push(nuevo);
      }
      const resumen = yaDicho(o.resumen, d.texto) ? "" : sinEcos(o.resumen, [...dicho, ...objetivos].join("\n"));
      const pasos = el("ol", { className: "dlg-objetivos" });
      pasos.append(...objetivos.map((t) => el("li", { textContent: t })));
      const premios = recompensasDe(o.premios).map((r) => [r.nombre, r.tipo === "objeto" ? tx("Item", "Objeto") : tx("Badge", "Insignia")] as const);
      detalle.replaceChildren(...(resumen ? [parrafo(resumen)] : []),
        ...(objetivos.length ? [grupo(tx("What you have to do", "Lo que tienes que hacer")), pasos] : []),
        ...(premios.length ? [grupo(tx("What you will get", "Lo que recibirás")), datos(premios)] : []));
    }
    if (!o && !corto && !d.opciones.length) estado.textContent = tx("No reply. Close and try again later.", "No hay respuesta. Cierra y prueba más tarde.");
    ver.hidden = !resto.textContent && !detalle.children.length;
    desplegar(false);
    pintarLeer();
    opciones.replaceChildren(...d.opciones.map((t, i) => {
      const letra = esMovil(perfil().clase) ? "" : teclaDeOpcion(i, d.opciones.length, esJuez(d));
      const pulsar = (e: MouseEvent): void => { if (!(e?.detail > 1)) elegir(i + 1); }; // the second click of a double click would answer the next line
      // an offer is accepted or left with buttons; any other answer is a row of the house
      const b = o ? boton(t, { tipo: i ? undefined : "primario", alPulsar: pulsar }) : fila({ icono: "chat-text", nombre: t, marca: letra || undefined, va: !letra, alPulsar: pulsar });
      if (o && letra) b.append(piezaTecla(letra));
      b.dataset.n = String(i + 1);
      b.addEventListener("keydown", (e) => { if (e.repeat) e.preventDefault(); }); // so would a held Enter
      return b;
    }));
    caja.hidden = false;
    mover?.recolocar(); // its own spot (the player's, else the world's) once it is shown and has its real size; else the side
    caja.scrollTop = cuerpo.scrollTop = 0; // a new line starts at its head
    if (esJuez(d) || !ver.hidden) enfocarCaja(caja); // no default verdict or focus below the fold
    else ((opciones.firstElementChild as HTMLElement | null) ?? adios).focus({ preventScroll: true });
  };
  rechazoVisto = c.estado.ultimoRechazo;
  c.alCambiar((que) => { if (que === "dialogo") pintar(); });
  addEventListener("keydown", (e) => {
    if (caja.hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || construyendo(view)) return;
    const d = c.dialogo();
    if (!d?.opciones.length) return;
    if (teclas.es(e, "usar")) { e.preventDefault(); if (!esJuez(d)) elegir(1); return; }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && Number(n[1]) <= d.opciones.length) { e.preventDefault(); elegir(Number(n[1])); }
  });
  caja.addEventListener("keydown", (e) => {
    if (e.key === "Tab") retenerTab(caja, e);
    if (e.code === "Tab" || /^(Enter|NumpadEnter|Space)$/.test(e.code)) e.stopPropagation();
  });
  capa({ id: "dialogo", rango: RANGO.modo, abierta: () => !caja.hidden, cede: () => construyendo(view), cerrar: () => c.adios(), el: () => caja });
  if (teclaQ) montarTeclaQ({ dialogo: () => c.dialogo(), elegir }, caja, view);
  pintar();
  return elegir;
}

export function teclaDeOpcion(i: number, n: number, soloNumero = false): string {
  if (!soloNumero && (i === 0 || i === n - 1)) {
    const key = teclas.etiqueta(i ? "soltar" : "usar");
    if (key && !key.startsWith("Ctrl+")) return key;
  }
  return i < 9 ? String(i + 1) : "";
}
