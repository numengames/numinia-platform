// The game menu: Escape with nothing open (capas.ts), Start on a gamepad, or the «Game menu» entry of the bar's Menú opens a
// native <dialog> (modal on a phone) with six entries no declared entry can replace: Continue · Settings · Controls and help ·
// User zone · People · Leave. An entry with nothing behind it in this page is left out. After them come the entries a feature
// or an addon declares as data (`menu.agregar`). It also opens when the browser ends full screen on its own (it keeps that
// Escape for itself). Every entry is a real button with a one-line spoken description; ↑ ↓ Home End move; opening it is
// announced. Loaded on demand (menu-juego-puerta.ts); the pure parts (entries, validation, who may open) are in
// menu-juego-logica.ts.
// On a computer it is drawn as the traveller's book, two pages: the menu on the left; «Match» on the right (Top menu, Camera,
// Notices, then the declared entries), with the keys in effect. A touch screen keeps the one narrow column. The inside is made of
// the house pieces (piezas.ts); leaving is asked on its own two pages (menu-juego-salida.ts).
import { RANGO, capa, escribeTexto } from "./capas.ts";
import { teclado } from "./teclado.ts";
import { teclas } from "./teclas.ts";
import { armarVuelta } from "./ajustes-foco.ts";
import { hayAlgoAbierto, pintarCerrar } from "./cerrar.ts";
import { marcoDeId, ponerAcceso, vestirMarco } from "./marco-casa.ts";
import { cabeza, datos, dosPaginas, fila, leer, nota } from "./piezas.ts";
import { paginasDeSalida } from "./menu-juego-salida.ts";
import { decirALectores, flotante } from "./paneles.ts";
import { registrarEnPagina, ventanas } from "./ventanas.ts";
import { esTactil } from "./perfil-aparato.ts";
import { filasDeAyuda, siguienteEntrada, entradasVisibles } from "./menu-logica.ts";
import { FIJAS, PARTIDA, TECLA_DE, abrirPuerta, fraseAlAbrir, puedeAbrir, salidaAjena, textosFijas, textosPartida, validarEntrada } from "./menu-juego-logica.ts";
import type { EntradaMenu, IdFija, ResultadoMenu } from "./menu-juego-logica.ts";
import { ultimaSalidaPropia } from "./menu-juego-puerta.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";

void import("./menu-juego-estilo.ts").catch(() => null); // the look (menu-juego.css) is a side chunk; under node there is no CSS

export type { EntradaMenu, ResultadoMenu };

const ICONO_FIJA: Record<IdFija, string> = { continuar: "globe-hemisphere-west", ajustes: "gear", controles: "keyboard", zona: "user", gente: "users", salir: "sign-out" };
const enOrdenador = (): boolean => !esTactil() && !document.documentElement.dataset.aparato?.startsWith("movil");
/** The page's button behind a «Match» row; null when this page has none or keeps it from this person. */
const puertaViva = (id: string): HTMLButtonElement | null => {
  const b = document.getElementById(id) as HTMLButtonElement | null;
  return b && !b.hidden && !b.disabled ? b : null;
};
export type MenuJuego = ReturnType<typeof montarMenu>;

type Dialogo = { dialog: HTMLDialogElement; cuerpo: HTMLElement; abrir(): void; cerrar(): void; volver: HTMLElement | null };

/** A framed desktop window or a modal phone sheet. Escape can go back one page instead of closing it. */
function dialogo(id: string, titulo: () => string, atras?: () => void): Dialogo {
  const dialog = document.createElement("dialog");
  dialog.id = id; dialog.className = "panel-j5 menu-juego"; dialog.setAttribute("aria-labelledby", `${id}-titulo`);
  const cabeza = document.createElement("header");
  const h2 = document.createElement("h2"); h2.id = `${id}-titulo`; h2.tabIndex = -1;
  const cerrarB = document.createElement("button"); cerrarB.type = "button"; cerrarB.className = "cerrar"; pintarCerrar(cerrarB);
  alCambiarIdioma(() => { h2.textContent = titulo(); }); // runs now too
  cabeza.append(h2, cerrarB);
  const cuerpo = document.createElement("div"); cuerpo.className = "cuerpo";
  dialog.append(cabeza, cuerpo);
  vestirMarco(dialog, marcoDeId(id));
  document.body.appendChild(dialog);
  const flota = flotante();
  if (flota) registrarEnPagina({ id, idCapa: id, el: dialog, titulo, abierta: () => dialog.open, cerrar: () => d.cerrar(), atras });
  else capa({ id, rango: RANGO.modal, abierta: () => dialog.open, cerrar: atras ?? (() => dialog.close()), el: () => dialog });
  let volver: HTMLElement | null = null;
  const d: Dialogo = {
    dialog, cuerpo,
    get volver() { return volver; }, set volver(x) { volver = x; },
    abrir() {
      if (dialog.open) return;
      volver = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      if (flota) { dialog.show(); ventanas.abrio(id); }
      else dialog.showModal();
    },
    cerrar() {
      if (!dialog.open) return;
      dialog.close();
      if (flota) ventanas.cerro(id);
      if (volver?.isConnected) volver.focus({ preventScroll: true });
      volver = null;
    },
  };
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    if (flota && ventanas.sello(id)) ventanas.cerro(id);
    if (volver?.isConnected && document.activeElement === document.body) volver.focus({ preventScroll: true });
    volver = null;
  });
  cerrarB.addEventListener("click", () => d.cerrar());
  // what is typed or touched inside a menu belongs to it: never the walking, the camera or the joystick (Escape is the router's,
  // which listens first)
  for (const t of ["keydown", "pointerdown", "wheel"]) dialog.addEventListener(t, (e) => e.stopPropagation());
  dialog.addEventListener("click", (e) => { // a click on the dimmed page around the panel closes it
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.cerrar();
  });
  return d;
}

export type OpcionesMenu = {
  /** The «Game menu» entry of the bar's Menú. */
  boton: HTMLButtonElement;
  /** What each fixed entry opens: the page's settings window, its keys-and-help panel, the player sheet, the people panel. */
  abrirAjustes(): void; abrirAyuda(): void; abrirZona(): void; abrirGente(): void;
  /** False when this page has nothing behind a fixed entry: it is left out. */
  hay?(id: IdFija): boolean;
  /** Leave the world: the page closes the connection and says so. */
  salir(): void;
  /** Joined to the world (the loading screen and a lost connection are not). */
  unido(): boolean;
  /** Something that is not a layer owns the screen (build mode, taking a photo, a dartboard…): Escape does not open the menu. */
  modo(): boolean;
  /** Headset on or AR running: VR has its own menu. */
  enXR(): boolean;
};

export function montarMenu(o: OpcionesMenu) {
  const { boton } = o;
  const menu = dialogo("menu-juego", () => tx("Game menu", "Menú de juego"), () => saliendo ? seguir() : cerrar());
  function seguir(): void {
    saliendo = false; pintar();
    lista.querySelector<HTMLElement>("#menu-juego-salir")?.focus();
  }
  const lista = menu.cuerpo; // every row of both pages hangs from it
  const extras: EntradaMenu[] = [];
  let saliendo = false;

  // ---- «Controls and help» on a touch screen: the page's own touch map (#help); a keyboard device gets the keys panel ----
  const tactil = dialogo("menu-controles", () => tx("Controls and keys", "Controles y teclas"));
  const pintarTactil = (): void => {
    const filas = filasDeAyuda(document.getElementById("help")?.textContent ?? "");
    tactil.cuerpo.replaceChildren(datos(filas.filter((f) => f.tecla).map((f) => [f.tecla!, f.que] as const)),
      ...filas.filter((f) => !f.tecla).map((f) => nota(f.que)),
      nota(tx("Settings has text size, high contrast, less motion and spoken notices.", "Ajustes tiene tamaño de letra, alto contraste, menos movimiento y avisos hablados.")));
  };

  // ---- the entries ----
  const cerrar = (): void => { saliendo = false; menu.cerrar(); };
  // The dialog's delayed close event must not steal focus from the destination.
  const entonces = (f: () => void) => (): void => { menu.volver = null; cerrar(); f(); };
  // ---- «Settings» from this menu comes back to it (ajustes-foco.ts): only when nothing else holds the screen ----
  let olvidarVuelta: (() => void) | null = null;
  const aAjustes = (): void => {
    const origen = menu.volver;
    menu.volver = null; // its «close» event arrives after Settings is up: it must not take the focus back from it
    cerrar();
    const ajustes = document.getElementById("ajustes") as HTMLDialogElement | null;
    if (!ajustes || o.modo() || hayAlgoAbierto(null)) return o.abrirAjustes();
    olvidarVuelta = armarVuelta({
      ventana: ajustes, puerta: document.getElementById("ajustes-abrir"), pagina: document, abrir: o.abrirAjustes,
      nombre: () => tx("Game menu", "Menú de juego"),
      teclas: (pulsar) => teclado.escuchar({ id: "menu-juego:vuelta", capa: RANGO.tecla, captura: true, enCampo: true, pulsar }),
      esMenu: (e) => teclas.es(e, "menu") && !escribeTexto(e.target),
      volver: () => {
        if (!o.modo() && !hayAlgoAbierto(null) && abrir()) { menu.volver = origen; lista.querySelector<HTMLElement>("#menu-juego-ajustes")?.focus({ preventScroll: true }); }
      },
    });
  };
  const acciones: Record<IdFija, () => void> = {
    continuar: cerrar,
    ajustes: aAjustes,
    controles: entonces(() => { if (esTactil()) { pintarTactil(); tactil.abrir(); } else o.abrirAyuda(); }),
    zona: entonces(o.abrirZona),
    gente: entonces(o.abrirGente),
    salir: () => { saliendo = true; pintar(); },
  };
  const entradas = (): { id: string; fija: boolean; etiqueta: string; describe?: string; accion(): void }[] => {
    const t = textosFijas();
    return [
      ...FIJAS.filter((id) => o.hay?.(id) ?? true).map((id) => ({ id: id as string, fija: true, etiqueta: t[id].etiqueta, describe: t[id].describe, accion: acciones[id] })),
      ...extras.map((e) => ({ ...e, fija: false, accion: entonces(e.accion) })),
    ];
  };
  /** One row: icon, name, and the key in effect (a computer) or ›. The line of help is read out, and shown on a touch screen. */
  const renglon = (id: string, nombre: string, describe: string | undefined, dibujo: string, accionTecla: string | null, accion: () => void): HTMLButtonElement => {
    const t = enOrdenador() && accionTecla ? teclas.etiqueta(accionTecla) : "";
    const pista = t === "Tab" ? tx("Tab in the world. Here Tab moves the focus.", "Tab en el mundo. Aquí Tab mueve el foco.") : t ? tx(`Key ${t}.`, `Tecla ${t}.`) : "";
    const ayuda = [describe, pista].filter(Boolean).join(" ");
    const b = fila({ icono: dibujo, nombre, sub: ayuda || undefined, marca: t || undefined, va: !t, datos: { entrada: id }, alPulsar: accion });
    if (t === "Tab") b.title = pista;
    else if (t && accionTecla) b.dataset.atajo = accionTecla;
    b.id = `menu-juego-${id}`; b.classList.add("entrada-juego"); b.setAttribute("aria-label", nombre);
    b.querySelector(".lb-fila-n")?.classList.add("et");
    b.querySelector("kbd")?.classList.add("mj-tecla");
    b.querySelector("kbd")?.setAttribute("aria-hidden", "true");
    const d = b.querySelector("small");
    if (d) { d.className = "desc"; d.id = `${b.id}-d`; b.setAttribute("aria-describedby", d.id); }
    return b;
  };
  const partida = (): (typeof PARTIDA)[number][] => PARTIDA.filter((p) => puertaViva(p.puerta));
  /** Fold the menu and press the page's own button: what it opens keeps the focus. */
  const aLaPuerta = (id: string): void => {
    menu.volver = null; cerrar();
    const b = puertaViva(id);
    if (b) abrirPuerta(b, (x) => document.getElementById(x)?.querySelector<HTMLElement>("button"));
  };
  function pintar(): void {
    const pc = enOrdenador();
    const foco = lista.contains(document.activeElement) ? document.activeElement?.id : "";
    menu.dialog.classList.toggle("libro-pc", pc);
    const titulo = menu.dialog.querySelector(`#menu-juego-titulo`);
    if (titulo) titulo.textContent = saliendo ? tx("Leave the world", "Salir del mundo") : tx("Game menu", "Menú de juego");
    const { raiz, izq, pag } = dosPaginas(menu.cuerpo, "mj");
    raiz.classList.add("entradas");
    raiz.setAttribute("role", "group"); raiz.setAttribute("aria-label", tx("Game menu entries", "Entradas del menú de juego"));
    izq.classList.add("mj-pagina"); pag.classList.add("mj-pagina");
    ponerAcceso(menu.dialog, saliendo ? "" : "ir-menu-juego");
    if (saliendo) { // a narrow screen shows the question, not just its section list
      leer(raiz);
      const p = paginasDeSalida(izq, pag, { idPregunta: "menu-juego-salir-pregunta", juego: cerrar, seguir, salir: () => { cerrar(); o.salir(); } });
      p.seguir.id = "menu-juego-quedarme"; p.salir.id = "menu-juego-irme";
      p.seguir.focus({ preventScroll: true });
      decirALectores(p.pregunta);
      return;
    }
    const der = pc ? pag : izq;
    if (pc) {
      izq.append(...cabeza(tx("Traveller's book", "Libro del viajero"), tx("Game menu", "Menú de juego")));
      der.append(...cabeza("", tx("Session", "Partida")));
      const t = textosPartida();
      for (const p of partida()) {
        const b = renglon(`partida-${p.id}`, t[p.id], undefined, p.icono, p.tecla, () => aLaPuerta(p.puerta));
        delete b.dataset.entrada; b.dataset.partida = p.id; // not a menu entry: a declared one can neither collide nor replace it
        der.appendChild(b);
      }
    } else pag.remove();
    for (const e of entradas()) {
      const id = e.id as IdFija;
      (e.fija ? izq : der).appendChild(renglon(e.id, e.etiqueta, e.describe, e.fija ? ICONO_FIJA[id] : "scroll", e.fija ? TECLA_DE[id] : null, e.accion));
    }
    // Language, key and permission changes rebuild the rows. Keep the keyboard in this menu.
    if (foco) ([...lista.querySelectorAll("button")].find(b => b.id === foco) ?? lista.querySelector("button"))?.focus();
  }
  const focoPrimero = (): void => { lista.querySelector("button")?.focus({ preventScroll: true }); };
  alCambiarIdioma(() => { if (menu.dialog.open) pintar(); });
  teclas.alCambiar(() => { if (menu.dialog.open) pintar(); }); // a rebound key shows at once
  // Use the very same button as a click, including the return from Settings. The modal otherwise eats these keys.
  teclado.escuchar({ id: "menu-juego:atajos", captura: true, capa: RANGO.modal, pulsar: e => {
    if (!menu.dialog.open || !menu.dialog.contains(e.target as Node) || e.defaultPrevented || e.isComposing) return;
    if (e.shiftKey || e.altKey || e.key === "Tab" || e.key === "Enter" || e.key === " ") return;
    const b = [...lista.querySelectorAll<HTMLButtonElement>("[data-atajo]")].find(b => teclas.es(e, b.dataset.atajo!));
    if (!b) return;
    e.preventDefault(); if (!e.repeat) b.click(); return true;
  } });
  menu.dialog.addEventListener("click", e => {
    if (saliendo && (e.target as Element).closest(".mc-esc")) { e.stopPropagation(); seguir(); }
  }, true);
  menu.dialog.addEventListener("keydown", (e) => {
    const bs = [...lista.querySelectorAll("button")].filter(b => b.getClientRects().length);
    const sig = siguienteEntrada(entradasVisibles(bs.map(() => false)), bs.indexOf(document.activeElement as HTMLButtonElement), e.key);
    if (sig !== null) { e.preventDefault(); bs[sig]?.focus(); }
  });

  // ---- open and close ----
  const abierto = (): boolean => menu.dialog.open;
  function abrir(): boolean {
    if (abierto()) return true;
    if (!puedeAbrir({ unido: o.unido(), saliendo: false, enXR: o.enXR() })) return false;
    olvidarVuelta?.(); // back here by another door: a return still pending is stale
    saliendo = false; pintar();
    menu.abrir();
    boton.setAttribute("aria-expanded", "true");
    focoPrimero(); // «Continue»: a quiet start, Enter goes back to the world
    const enPartida = enOrdenador() ? partida().map((p) => textosPartida()[p.id]) : [];
    const filas = entradas();
    decirALectores(fraseAlAbrir([...filas.filter((e) => e.fija).map((e) => e.etiqueta), ...enPartida, ...filas.filter((e) => !e.fija).map((e) => e.etiqueta)]));
    return true;
  }
  menu.dialog.addEventListener("close", () => { if (!menu.dialog.open) { boton.setAttribute("aria-expanded", "false"); saliendo = false; } });
  /** Opens only if nothing else owns the screen: what an Escape, or the end of full screen, may open over. */
  const abrirSiLibre = (): void => { if (!o.modo() && !hayAlgoAbierto(null)) abrir(); };

  // ---- the browser kept that Escape: the page only learns that full screen went away ----
  let tuvoPantalla = !!document.fullscreenElement;
  document.addEventListener("fullscreenchange", () => {
    const hay = document.fullscreenElement === document.documentElement; // the page's own full screen, not a video's or a panel's
    if (tuvoPantalla && !hay && salidaAjena(performance.now(), ultimaSalidaPropia())) abrirSiLibre();
    tuvoPantalla = hay;
  });

  return {
    abrir, abrirSiLibre, cerrar, get abierto() { return abierto(); },
    alternar(): void { if (abierto()) cerrar(); else abrir(); },
    /** Entries, in order: the fixed ones this page has, then the declared ones. */
    entradas: (): { id: string; etiqueta: string; fija: boolean }[] => entradas().map((e) => ({ id: e.id, etiqueta: e.etiqueta, fija: e.fija })),
    /** A feature or an addon adds an entry (data: a label and an action). It can never replace or hide a fixed one. */
    agregar(e: EntradaMenu): ResultadoMenu {
      const r = validarEntrada(e, extras.map((x) => x.id));
      if (!r.ok) return r;
      extras.push({ id: e.id, etiqueta: e.etiqueta.trim(), ...(e.describe ? { describe: String(e.describe).slice(0, 120) } : {}), accion: e.accion });
      if (menu.dialog.open) pintar();
      return r;
    },
    quitar(id: string): boolean { const i = extras.findIndex((x) => x.id === id); if (i < 0) return false; extras.splice(i, 1); if (menu.dialog.open) pintar(); return true; },
  };
}
