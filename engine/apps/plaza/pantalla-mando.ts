// The «browsing» part of the «Screen» panel (lazy, with it): individual or shared mode, who operates, take / hand over, and the
// address everybody sees. Contract: docs/extender/pantallas-compartidas.md. It only asks: the server decides each order, and
// «Done» is said when the server's state shows it. Plain buttons, labels and forms (keyboard, touch, screen readers).
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Control } from "../../features/web/client.ts";
import { boton, botonera, campo, nota, parrafo } from "./piezas.ts";

type Res = { ok: true } | { ok: false; why: string };
export type WebMando = {
  estado: { puede: boolean; mias: string[]; ultimoRechazo: string };
  control(id: string): Control;
  compartir(id: string, activa?: boolean): Res;
  tomar(id: string): Res;
  ceder(id: string, a?: number): Res;
  navegar(id: string, url: string): Res;
};
/** The content the panel is on: the web screen's id and the address it shows now. */
export type Contenido = { id: string; url: string };
/** The pixels-only alternative, as the panel stands: may this browser capture, may this person show here, is a capture already
 * running, and where it would go (a video screen; one has to be chosen first; none near, so only an own window). */
export type Pixeles = { captura: boolean; permitido: boolean; emitiendo: boolean; occupied?: boolean; destino: "video" | "elegir" | "ventana" };

export function montarMando(textos: (() => void)[], web: WebMando, gente: () => { id: number; nombre: string }[], direccion: (t: string) => string, decir: (t: string) => void, irAPixeles: (destino: "video" | "elegir") => void = () => {}) {
  const nodo = <K extends keyof HTMLElementTagNameMap>(tag: K, texto?: () => string, clase = ""): HTMLElementTagNameMap[K] => {
    const e = (tag === "button" ? boton("") : tag === "p" ? clase === "nota" ? nota("") : parrafo("")
      : tag === "input" ? campo() : clase === "fila" ? botonera() : document.createElement(tag)) as HTMLElementTagNameMap[K];
    if (tag === "select") e.className = "lb-campo";
    if (texto) textos.push(() => { e.textContent = texto(); });
    return e;
  };
  const titulo = nodo("p", () => tx("Browsing:", "Navegación:")); titulo.tabIndex = -1;
  const modo = nodo("p"), actual = nodo("p", undefined, "nota");
  const compartirB = nodo("button", () => tx("Share the browsing", "Compartir la navegación"));
  const individualB = nodo("button", () => tx("Return to individual mode", "Volver al modo individual"));
  const tomarB = nodo("button", () => tx("Take or recover control", "Tomar o recuperar el control"));
  const fila = nodo("div", undefined, "fila"); fila.append(compartirB, individualB, tomarB);

  const url = nodo("input"); url.type = "url"; url.id = "pantalla-navegar"; url.autocomplete = "off";
  const lUrl = nodo("label", () => tx("Address everybody will see", "Dirección que verán todos")); lUrl.htmlFor = url.id;
  const abrir = nodo("button", () => tx("Open for everybody", "Abrir para todos")); abrir.type = "submit";
  const filaUrl = nodo("div", undefined, "fila"); filaUrl.append(url, abrir);
  const navegar = nodo("form"); navegar.noValidate = true; navegar.append(lUrl, filaUrl);

  const quien = nodo("select"); quien.id = "pantalla-ceder-a";
  const lQuien = nodo("label", () => tx("Hand over control to", "Ceder el control a")); lQuien.htmlFor = quien.id;
  const cederB = nodo("button", () => tx("Hand over", "Ceder"));
  const libreB = nodo("button", () => tx("Leave control free", "Dejar el control libre"));
  const filaCeder = nodo("div", undefined, "fila"); filaCeder.append(quien, cederB, libreB);
  const ceder = nodo("div"); ceder.append(lQuien, filaCeder);

  // the pixels-only alternative: its press asks for one tab (the panel wires it); the general share button stays apart
  const pixeles = nodo("div"), pixelesEstado = nodo("p", undefined, "nota");
  const pixelesB = nodo("button", () => tx("Show a tab as pixels only", "Mostrar una pestaña solo como imagen"));
  pixeles.append(
    nodo("p", () => tx("Pixels only: others see the picture of a tab. Its sound and address are not sent and nobody can control it.", "Solo imagen: las demás personas ven la imagen de una pestaña. No se envían su sonido ni su dirección y nadie puede controlarla.")),
    nodo("p", () => tx("Choose a tab, not a window or the desktop. Everything in it is visible: close private data first. If the browser cannot confirm it is a tab, nothing is shared. For a window, desktop or sound, use «Share screen».", "Elige una pestaña, no una ventana ni el escritorio. Se verá todo su contenido: cierra antes todo lo privado. Si el navegador no puede confirmar que es una pestaña, no se comparte nada. Para una ventana, el escritorio o el sonido, usa «Compartir pantalla»."), "nota"),
    pixelesEstado, pixelesB);

  const ayuda = nodo("details"); ayuda.append(nodo("summary", () => tx("What is shared, and its limits", "Qué se comparte y sus límites")));
  for (const t of [
    () => tx("Individual browsing: each visitor follows their own links. Synchronised link: everybody gets the address the operator writes here, and each browser opens its own copy of the page; the screen's own address is kept. Shared tab: everybody sees the same picture, not a page they can use.", "Navegación individual: cada visitante sigue sus propios enlaces. Enlace sincronizado: todos reciben la dirección que el operador escribe aquí y cada navegador abre su propia copia de la página; la dirección propia de la pantalla se conserva. Pestaña emitida: todos ven la misma imagen, no una página que puedan usar."),
    () => tx("With a synchronised link, what is pressed or typed inside the page is not shared, nor is scrolling or video pause. Operating a screen never gives control of a computer or a tab.", "Con el enlace sincronizado no se comparte lo que se pulsa o se escribe dentro de la página, ni el desplazamiento ni la pausa de un vídeo. Manejar una pantalla nunca da el control de un ordenador ni de una pestaña."),
    () => tx("The whole synchronised address is sent to everybody in this world: do not include keys, sessions or private links. Only sites on this world's list.", "La dirección sincronizada se envía entera a todas las personas de este mundo: no incluyas claves, sesiones ni enlaces privados. Solo sitios de la lista de este mundo."),
    () => tx("«Reopen just for me» returns only your view to the screen link. When the operator opens a link, even the same one, everyone returns to it. Sites that block embedding open in a tab instead.", "«Reabrir solo para mí» te devuelve al enlace de la pantalla sin cambiar la vista de los demás. Cuando el operador abre un enlace, aunque sea el mismo, todos vuelven a él. Los sitios que no se dejan mostrar dentro se abren en una pestaña."),
    () => tx("Computer: you can use the page on the screen, and capture a tab if the browser offers it.", "Ordenador: puedes usar la página en la pantalla y capturar una pestaña si el navegador lo permite."),
    () => tx("Phone or tablet: you can use the page on the screen; most cannot capture a tab. Seeing somebody else's live picture needs a browser with video decoding (WebCodecs).", "Móvil o tableta: puedes usar la página en la pantalla; la mayoría no puede capturar una pestaña. Ver la imagen en directo de otra persona requiere un navegador con descodificación de vídeo (WebCodecs)."),
    () => tx("VR headset: the page cannot be used inside VR (you get a card with the address) and this panel is not shown there. A shared tab is seen on a video screen if the headset's browser can decode video.", "Visor de realidad virtual: dentro no se puede usar la página (aparece una tarjeta con la dirección) y este panel no se muestra. Una pestaña emitida se ve en una pantalla de vídeo si el navegador del visor puede descodificar vídeo."),
    () => tx("A shared tab is temporary and not saved. It is seen only near the video screen and covers the page there while it arrives; whoever cannot decode it keeps the page.", "La pestaña emitida es temporal y no se guarda. Solo se ve cerca de la pantalla de vídeo y tapa allí la página mientras llega; quien no pueda descodificarla sigue viendo la página."),
  ]) ayuda.append(nodo("p", t, "nota"));

  const parte = nodo("section"); parte.id = "pantalla-mando"; parte.hidden = true; parte.append(titulo, modo, actual, fila, navegar, ceder, pixeles, ayuda);

  let en: Contenido | null = null, firma = "", pix: Pixeles | null = null;
  /** The order on its way: true once the server's state shows what was asked. */
  let espera: (() => boolean) | null = null;
  const poner = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };

  function pintar(que: Contenido | null, p: Pixeles | null = null): void {
    pix = p;
    if (que?.id !== en?.id) { url.value = ""; espera = null; }
    en = que;
    parte.hidden = !que;
    if (!que) return;
    const foco = document.activeElement as HTMLElement | null;
    const c = web.control(que.id), mio = c.mando === "mio";
    poner(modo, !c.compartida ? tx("Individual mode: each visitor follows their own links.", "Modo individual: cada visitante sigue sus propios enlaces.")
      : mio ? tx("Shared mode: you operate this screen.", "Modo compartido: tú manejas esta pantalla.")
      : c.operador < 0 ? tx("Shared mode: nobody operates this screen.", "Modo compartido: nadie maneja esta pantalla.")
      : tx(`Shared mode: ${c.nombre} operates this screen.`, `Modo compartido: ${c.nombre} maneja esta pantalla.`));
    actual.hidden = !c.compartida;
    poner(actual, tx(`Everybody sees: ${que.url}`, `Todos ven: ${que.url}`));
    compartirB.hidden = c.compartida || !(web.estado.puede || web.estado.mias.includes(que.id));
    individualB.hidden = !c.compartida || c.mando === "no";
    tomarB.hidden = !c.compartida || c.mando !== "puede";
    navegar.hidden = ceder.hidden = !mio;
    if (mio) {
      const lista = gente(), nueva = lista.map((g) => `${g.id}:${g.nombre}`).join("|");
      if (nueva !== firma) { // refilled only when somebody comes or goes, so the choice is not lost to the repaint
        firma = nueva;
        const antes = quien.value;
        quien.replaceChildren(...lista.map((g) => { const o = document.createElement("option"); o.value = String(g.id); o.textContent = g.nombre; return o; }));
        quien.value = lista.some((g) => String(g.id) === antes) ? antes : String(lista[0]?.id ?? "");
      }
      cederB.disabled = quien.disabled = lista.length === 0;
    }
    pixeles.hidden = !p;
    if (p) {
      pixelesB.hidden = !p.captura || !p.permitido || p.emitiendo || !!p.occupied || p.destino === "ventana";
      const porque = !p.captura ? tx("This browser cannot capture a tab. Ask somebody on a computer, or follow the page yourself.", "Este navegador no puede capturar una pestaña. Pídeselo a alguien que use un ordenador o sigue la página por tu cuenta.")
        : !p.permitido ? tx("In this world you may not share on screens.", "En este mundo no puedes emitir en las pantallas.")
        : p.occupied ? tx("This screen is showing a live video.", "Esta pantalla ya muestra un directo.")
        : p.emitiendo ? tx("You are already sharing. Stop before choosing something else.", "Ya estás emitiendo. Deja de compartir antes de elegir otra cosa.")
        : p.destino === "ventana" ? tx("It needs a video screen near: there is none, so only you would see it.", "No hay ninguna pantalla de vídeo cerca. Solo tú lo verías.")
        : p.destino === "elegir" ? tx("It needs a video screen: choose one in the list first.", "Elige primero una pantalla de vídeo en la lista.") : "";
      poner(pixelesEstado, porque); pixelesEstado.hidden = !porque;
    }
    // a control that had the focus and is gone would drop the keyboard on the page
    if (foco && parte.contains(foco)) for (let e: HTMLElement | null = foco; e && e !== parte; e = e.parentElement) if (e.hidden) { titulo.focus(); break; }
  }

  const pedir = (envio: () => Res, visto: () => boolean) => {
    decir(tx("Sending…", "Enviando…"));
    web.estado.ultimoRechazo = "";
    espera = visto;
    const r = envio();
    if (!r.ok) { espera = null; decir(r.why); }
  };
  compartirB.addEventListener("click", () => { const id = en?.id; if (id) pedir(() => web.compartir(id, true), () => web.control(id).mando === "mio"); });
  individualB.addEventListener("click", () => { const id = en?.id; if (id) pedir(() => web.compartir(id, false), () => !web.control(id).compartida); });
  tomarB.addEventListener("click", () => { const id = en?.id; if (id) pedir(() => web.tomar(id), () => web.control(id).mando === "mio"); });
  const soltar = (a: number) => { const id = en?.id; if (id) pedir(() => web.ceder(id, a), () => web.control(id).operador === a); };
  pixelesB.addEventListener("click", () => { if (pix && pix.destino !== "ventana") irAPixeles(pix.destino); });
  cederB.addEventListener("click", () => { if (quien.value) soltar(Number(quien.value)); });
  libreB.addEventListener("click", () => soltar(-1));
  navegar.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = en?.id, a = direccion(url.value);
    if (!id || !a) return;
    const serie = web.control(id).serie;
    pedir(() => web.navegar(id, a), () => web.control(id).serie > serie);
  });

  return {
    parte,
    pintar,
    /** Another order elsewhere in the panel, or the panel opened again. */
    olvidar: () => { espera = null; },
    /** What the web client says changed: answers the order on its way. */
    alCambiar(que: string): void {
      if (!espera) return;
      if (que === "rechazado") { espera = null; decir(web.estado.ultimoRechazo); }
      else if (que === "control" && espera()) { espera = null; url.value = ""; decir(tx("Done.", "Hecho.")); }
    },
  };
}
