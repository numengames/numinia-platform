// t_45ef2f70: the settings window itself (the dialog, its tabs and search, the «Este aparato» facts). menu-ajustes.ts keeps
// the registry and everything a setting DOES (applied before the first frame: stored choices, the power policy, the
// accessibility classes); this file only draws the window and arrives after the first frame (or when someone presses the
// gear, whichever comes first).
import type { Ajustes, Grupo, Valor, Vista } from "../../packages/client/src/ajustes.ts";
import { ID_IDIOMA } from "../../packages/client/src/ajustes-motor.ts";
import type { ClientSession } from "../../packages/client/src/index.ts";
import type { createView } from "../../packages/render/src/index.ts";
import { el } from "./dom.ts";
import { ICONO_DE_INDICE } from "./indice-juego.ts";
import { ajuste, boton as botonCasa, botonera, buscador, cabeza, datos, deslizador, dosPaginas, etiqueta, fila as filaCasa, interruptor, nota, selector, tecla, vacio } from "./piezas.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { filasAparato, filasIdentidad } from "./info-aparato.ts";
import { teclas } from "./teclas.ts";
import { hacerArrastrable } from "./arrastrar.ts";
import { capa, RANGO } from "./capas.ts";
import { flotante } from "./paneles.ts";
import { registrarEnPagina, ventanas } from "./ventanas.ts";
import { fieldsetFichero } from "./ajustes-fichero-ui.ts"; // U16B: export / load the settings by parts
import { tablaControles } from "./controles-ui.ts";
import type { Edicion } from "./edicion-puerta.ts";
import { categoriaInicial, categoriaTrasPulsar, categoriaVisible, modoAjustes, pestanaSiguiente } from "./ajustes-pestanas.ts";
import { coincide, filtrarAccion, filtrarTeclas } from "./ajustes-busqueda.ts";
import { aLaVista, destinoDeVuelta, retenerTab } from "./ajustes-foco.ts";
import { acceso } from "./ajustes-accesos.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden

type View = Awaited<ReturnType<typeof createView>>;
/** Inside the menu, O closes it unless the key is text being typed. */
const escribeTexto = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
  return el.tagName === "INPUT" && !["checkbox", "radio", "range", "button", "submit", "reset", "color"].includes((el as HTMLInputElement).type);
};

const TECLAS = (): Record<string, string> => ({ Escape: "Escape", Space: tx("Space", "Espacio"), Enter: tx("Enter", "Intro"), Tab: tx("Tab", "Tabulador"), Delete: tx("Delete", "Supr"), Backspace: tx("Backspace", "Retroceso"), ShiftLeft: tx("Shift", "Mayús"), ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" });
const nombreTecla = (code: string): string => TECLAS()[code] ?? code.replace(/^Key/, "").replace(/^Digit/, "").replace(/^Numpad/, tx("Numpad ", "Teclado numérico "));
function textoValor(s: Vista): string {
  if (s.tipo === "bool") return s.valor ? tx("on", "sí") : tx("off", "no");
  if (s.tipo === "numero") return `${s.valor}${s.unidad ? ` ${s.unidad}` : ""}`;
  if (s.tipo === "eleccion") return s.opciones?.find((o) => o.valor === s.valor)?.nombre ?? String(s.valor);
  return nombreTecla(String(s.valor));
}

export type MenuAjustes = { abrir(): boolean; cerrar(): void; abierto(): boolean };
export type ContextoMenu = { view: View; session: ClientSession; a: Ajustes; edicion: Edicion; informe: { bienvenidaMs?: number } };

export function montarMenuAjustes(c: ContextoMenu): MenuAjustes {
  const { view, session, a, edicion, informe } = c;
  const html = document.documentElement, $ = (id: string) => document.getElementById(id);
  const dlg = $("ajustes") as HTMLDialogElement | null, boton = $("ajustes-abrir") as HTMLButtonElement | null;
  const listaEl = $("ajustes-grupos"), estado = $("ajustes-estado"), titulo = $("ajustes-titulo");
  if (!dlg || !boton || !listaEl || !estado) { console.warn("[ajustes] faltan #ajustes, #ajustes-abrir, #ajustes-grupos o #ajustes-estado en la página"); /* i18n-ok: developer log */ return { abrir: () => false, cerrar() {}, abierto: () => false }; }
  const lista: HTMLElement = listaEl;
  // the look of the inside (ajustes.css) is a side chunk; under node there is no CSS and it does not matter. A window asked for before the look
  // has landed waits for it (a moment at most), so it never shows half dressed.
  let estiloListo = false, pideAbrir = false;
  void import("./ajustes-estilo.ts").catch(() => null).then(() => { estiloListo = true; if (pideAbrir) { pideAbrir = false; abrir(); } });

  let espera: ReturnType<typeof setTimeout> | undefined;
  const anunciar = (texto: string, ms = 0, soloLector = false) => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      estado.classList.toggle("solo-lector", soloLector); estado.textContent = texto;
      if (texto && !soloLector && acciones.contains(document.activeElement)) acciones.scrollIntoView({ block: "nearest" });
    }, ms);
  };
  const cid = (id: string) => `ajuste-${id}`;
  function elegir(id: string, v: Valor, ms = 0): void {
    const r = a.set(id, v);
    if (!r.ok) { anunciar(tx(`Not done: ${r.issues[0].message}`, `No: ${r.issues[0].message}`)); return; }
    const s = a.lista().find((x) => x.id === id);
    if (s) anunciar(`${s.nombre}: ${textoValor(s)}`, ms, true);
  }
  function fila(s: Vista): HTMLElement {
    const id = cid(s.id);
    let control: HTMLElement;
    if (s.tipo === "bool") { control = interruptor(s.valor === true, (v) => elegir(s.id, v)); control.id = id; }
    else if (s.tipo === "numero") { // a slider says its value itself; the status waits
      control = deslizador({ min: s.min ?? 0, max: s.max ?? 100, paso: s.paso ?? 1, valor: Number(s.valor), texto: (v) => textoValor({ ...s, valor: v }), alCambiar: (v) => elegir(s.id, v, 400) });
      control.querySelector("input")!.id = id;
      const out = control.querySelector("output")!; out.id = `${id}-v`; out.htmlFor.add(id);
    } else if (s.tipo === "eleccion") { control = selector((s.opciones ?? []).map((x) => ({ id: x.valor, texto: x.nombre })), String(s.valor), (v) => elegir(s.id, v)); control.id = id; }
    else control = tecla(nombreTecla(String(s.valor))); // a key is changed in the list of keys
    const r = ajuste({ nombre: s.nombre, ayuda: s.describe, control });
    r.classList.add("ajuste"); r.dataset.id = s.id; r.hidden = !s.visible;
    if (s.nota) {
      const n = el("small", { id: `${id}-n`, textContent: s.nota }); r.querySelector(".lb-ajuste-t")!.append(n);
      const c = r.querySelector(`#${CSS.escape(id)}`); c?.setAttribute("aria-describedby", `${c.getAttribute("aria-describedby") ?? ""} ${n.id}`.trim());
    }
    return r;
  }
  // The list of keys draws its rows again on every change: the search is applied again.
  function tablaTeclas(): HTMLElement {
    const t = tablaControles(teclas);
    new MutationObserver(() => { if (busqueda.trim() && !t.querySelector(".escuchando")) mostrar(); }).observe(t, { childList: true, subtree: true }); // a row waiting for its key stays in sight
    return t;
  }
  /** A group of the registry: its name (said aloud only when it is the one group of its category), a line and what it holds. */
  function bloque(id: string, nombre: string, describe: string | undefined, ...dentro: HTMLElement[]): HTMLFieldSetElement {
    const fs = el("fieldset", {}, el("legend", { className: "lb-grupo" }, etiqueta(nombre)), ...(describe ? [nota(describe)] : []), ...dentro);
    fs.dataset.grupo = id;
    return fs;
  }
  function grupoDom(g: Grupo): HTMLFieldSetElement {
    const fs = bloque(g.id, g.nombre, g.describe);
    // keymap v1: in Controls the old read-only key rows give way to the list of keys; a phone shows no key list
    const movil = (document.documentElement.dataset.aparato ?? "").startsWith("movil");
    // the language comes first: who cannot read the page looks for it there
    const orden = [...g.ajustes].sort((x, y) => Number(y.id === ID_IDIOMA) - Number(x.id === ID_IDIOMA));
    for (const s of orden) if (!(g.id === "controles" && s.tipo === "tecla")) fs.append(fila(s));
    if (g.id === "controles" && !movil) fs.append(tablaTeclas());
    fs.hidden = !g.ajustes.some((s) => s.visible);
    return fs;
  }
  // ---- the window: categories on the left, a search, the resets (MMO interface, M2) ----
  const CATEGORIAS: Array<{ id: string; nombre: string; icono: string }> = [
    { id: "juego", get nombre() { return tx("Game", "Juego"); }, icono: "game-controller" }, { id: "interfaz", get nombre() { return tx("Interface", "Interfaz"); }, icono: "desktop" },
    { id: "controles", get nombre() { return tx("Controls", "Controles"); }, icono: "hand-grabbing" }, { id: "graficos", get nombre() { return tx("Graphics", "Gráficos"); }, icono: "image-square" },
    { id: "sonido", get nombre() { return tx("Sound and voice", "Sonido y voz"); }, icono: "music-notes" }, { id: "accesibilidad", get nombre() { return tx("Accessibility", "Accesibilidad"); }, icono: "eye" },
    { id: "cuenta", get nombre() { return tx("Account and privacy", "Cuenta y privacidad"); }, icono: "user" },
    { id: "aparato", get nombre() { return tx("This device", "Este aparato"); }, icono: "info" },
  ];
  /** Which category a registry group lives in: the engine's groups by id; features' and worlds' groups are «Juego». */
  const categoriaDe = (grupo: string): string => ({ graficos: "graficos", aparato: "aparato", motor: "aparato", sonido: "sonido", controles: "controles", accesibilidad: "accesibilidad", interfaz: "interfaz", privacidad: "cuenta", identidad: "cuenta", qa: "cuenta", fichero: "cuenta" } as Record<string, string>)[grupo] ?? "juego";
  let categoria = "", busqueda = "";
  // Two pages of the book. Wide screen: the categories on the left are tabs (role=tablist; ↑ ↓ ← → Home End move between them), the
  // open one on the right. Narrow screen / phone profile: one page, each category a heading that folds and unfolds its settings.
  const cuerpo = el("div", { className: "cuerpo" }); lista.before(cuerpo);
  const { raiz, izq, pag } = dosPaginas(cuerpo, "ajustes");
  const nav = el("nav"); ligar(nav, "aria-label", "Settings categories", "Categorías de ajustes");
  const tiras = el("div"); tiras.setAttribute("role", "tablist"); tiras.setAttribute("aria-orientation", "vertical"); ligar(tiras, "aria-label", "Settings tabs", "Pestañas de ajustes");
  const salidas = el("div"); // the rows that leave for another window
  nav.append(tiras, salidas);
  const pintarIzquierda = (): void => { izq.replaceChildren(...cabeza(tx("Preferences", "Preferencias"), tx("Settings", "Ajustes")), nav); };
  const rotulo = etiqueta(""), tituloHoja = el("h2", { className: "lb-titulo", id: "ajustes-hoja-titulo" });
  let modo = modoAjustes(innerWidth, html.dataset.aparato ?? "");
  if (modo === "pestanas") categoria = "interfaz";
  const aplicarModo = (): boolean => {
    const nuevo = modoAjustes(innerWidth, html.dataset.aparato ?? "");
    const cambio = nuevo !== modo; modo = nuevo;
    dlg.classList.toggle("acordeon", modo === "acordeon");
    dlg.dataset.modo = modo;
    raiz.classList.toggle("lb-leyendo", modo === "acordeon"); // the one page a narrow screen shows is the settings
    if (modo === "pestanas") { lista.setAttribute("role", "tabpanel"); lista.setAttribute("aria-labelledby", categoria ? `ajustes-tab-${categoria}` : "ajustes-titulo"); } else { lista.removeAttribute("role"); lista.removeAttribute("aria-labelledby"); }
    return cambio;
  };
  const cajaBuscar = buscador(tx("Search a setting", "Buscar un ajuste"), () => {
    busqueda = buscar.value; pag.scrollTop = 0;
    const n = mostrar();
    anunciar(!busqueda.trim() ? "" : n === 1 ? tx("1 result", "1 resultado") : tx(`${n} results`, `${n} resultados`), 400, true); // once the typing stops
  });
  const buscar = cajaBuscar.querySelector("input")!; buscar.id = "ajustes-buscar";
  ligar(buscar, "placeholder", "Search a setting", "Buscar un ajuste"); ligar(buscar, "aria-label", "Search a setting", "Buscar un ajuste");
  const nada = el("div"); nada.hidden = true;
  const pintarNada = (): void => { nada.replaceChildren(vacio("magnifying-glass", tx("No setting matches.", "Ningún ajuste coincide."), tx("Try another word.", "Prueba con otra palabra."))); };
  const pagina = botonCasa(""); pagina.id = "ajustes-restablecer-pagina";
  const todo = $("ajustes-restablecer"); todo?.classList.add("lb-btn");
  const acciones = botonera(pagina, ...(todo ? [todo] : []));
  const pregunta = el("div", { hidden: true, id: "ajustes-pregunta" });
  pregunta.setAttribute("role", "group");
  pag.append(rotulo, tituloHoja, cajaBuscar, nada, lista, acciones, pregunta);
  estado.classList.add("lb-nota"); cuerpo.after(estado);
  dlg.querySelector(".pie")?.remove(); // its button is on the page now; the foot is the book's
  const nombreCat = (id: string): string => CATEGORIAS.find((c) => c.id === id)?.nombre ?? "";
  /** Draws the open category, or every match of the search. Returns how many settings and keys are shown. */
  function mostrar(): number {
    const q = busqueda.trim(), buscando = q !== "";
    let total = 0, nTeclas = 0;
    dlg!.classList.toggle("buscando", buscando);
    const visibles = new Map(a.lista().map((x) => [x.id, x.visible])); // once per call: lista() rebuilds every view
    const coinciden = new Set<string>(); // categories with at least one setting shown by the search
    for (const fs of lista.querySelectorAll<HTMLFieldSetElement>("fieldset")) {
      const cat = categoriaDe(fs.dataset.grupo ?? "");
      const contexto = [fs.querySelector("legend")?.textContent ?? "", nombreCat(cat)];
      let n = 0;
      for (const f of fs.querySelectorAll<HTMLElement>(".ajuste")) {
        const visible = visibles.get(f.dataset.id!) !== false;
        f.hidden = !visible || !coincide(q, f.textContent, ...contexto); if (!f.hidden) n++;
      }
      const tabla = fs.querySelector<HTMLElement>(".controles-tabla"); const nT = tabla ? filtrarTeclas(tabla, q, ...contexto) : 0; n += nT;
      const editar = fs.querySelector<HTMLElement>("#ajustes-editar-interfaz");
      if (editar && filtrarAccion(editar, q, edicion.disponible, ...contexto) && buscando) n++;
      if (n) coinciden.add(cat);
      fs.hidden = !n || !categoriaVisible(cat, categoria, buscando);
      if (!fs.hidden) { total += n; nTeclas += nT; }
    }
    const con = (c: string) => [...lista.querySelectorAll<HTMLFieldSetElement>("fieldset")].some((fs) => categoriaDe(fs.dataset.grupo ?? "") === c && [...fs.querySelectorAll<HTMLElement>(".ajuste")].some((f) => visibles.get(f.dataset.id!) !== false));
    const hay = new Map(CATEGORIAS.map((c) => [c.id, con(c.id)]));
    const tabs = [...tiras.querySelectorAll<HTMLButtonElement>("button")];
    const sel = !buscando && categoria && hay.get(categoria) ? categoria : tabs.find((b) => !b.hidden && hay.get(b.dataset.cat!))?.dataset.cat;
    for (const b of tabs) {
      const c = b.dataset.cat!, hayC = hay.get(c) === true, esta = !buscando && c === categoria;
      b.hidden = !hayC; b.setAttribute("aria-selected", String(esta)); b.setAttribute("aria-current", String(esta)); b.tabIndex = c === sel ? 0 : -1;
    }
    for (const sec of lista.querySelectorAll<HTMLElement>("section.cat")) { // folded sections: the heading shows its state
      const c = sec.dataset.cat!, abierta = categoriaVisible(c, categoria, buscando), cab = sec.querySelector<HTMLButtonElement>(".cat-cab")!;
      sec.hidden = buscando ? !coinciden.has(c) : hay.get(c) !== true;
      cab.setAttribute("aria-expanded", String(abierta)); sec.classList.toggle("abierta", abierta);
    }
    tituloHoja.textContent = buscando ? tx("Results", "Resultados") : nombreCat(categoria);
    tituloHoja.hidden = !tituloHoja.textContent || (modo === "acordeon" && !buscando); // a folded section's own heading already names it
    const propios = total - nTeclas, soloLeer = !a.lista().some((x) => categoriaDe(x.grupo) === categoria);
    rotulo.textContent = buscando ? (total === 1 ? tx("1 result", "1 resultado") : tx(`${total} results`, `${total} resultados`)) : soloLeer ? tx("Read only", "Solo se lee")
      : [propios === 1 ? tx("1 setting", "1 ajuste") : tx(`${propios} settings`, `${propios} ajustes`), nTeclas ? tx(`${nTeclas} keys`, `${nTeclas} teclas`) : ""].filter(Boolean).join(" · ");
    rotulo.hidden = tituloHoja.hidden;
    if (modo === "pestanas") lista.setAttribute("aria-labelledby", buscando ? tituloHoja.id : sel ? `ajustes-tab-${sel}` : "ajustes-titulo");
    acciones.hidden = buscando || !pregunta.hidden;
    pagina.hidden = !categoria || soloLeer;
    pagina.textContent = tx("Reset section", "Restablecer sección");
    nada.hidden = !buscando || total > 0;
    return total;
  }
  // read-only facts, live while open: this device and this visit, and who you are under Cuenta y privacidad
  const fuente = { view, session, desde: () => Number(informe.bienvenidaMs) || 0, ahora: () => performance.now() };
  const hechos = (id: string, nombre: () => string, describe: () => string, filas: () => [string, string][]) => {
    const r = el("div", { className: "ajuste info" }); r.dataset.id = `info.${id}`;
    let firma = "";
    const pintar = (): void => { const f = filas(), k = JSON.stringify(f); if (k !== firma) { firma = k; r.replaceChildren(datos(f)); } };
    return { bloque: () => bloque(id, nombre(), describe(), r), pintar };
  };
  const infos = [
    hechos("aparato", () => tx("This device", "Este aparato"), () => tx("What your device gives now and how this visit is going. «Graphics» changes it.", "Lo que da tu aparato ahora y cómo va esta visita. Se cambia en «Gráficos»."), () => filasAparato(fuente)),
    hechos("identidad", () => tx("Your identity", "Tu identidad"), () => tx("How this world knows you from this browser. Read-only.", "Cómo te conoce este mundo desde este navegador. Solo se lee."), () => filasIdentidad(fuente)),
  ];
  // the version and the licence notices of others (a file the build makes)
  const version = $("version-motor") ?? el("span");
  version.classList.add("texto-copiable");
  function bloqueMotor(): HTMLFieldSetElement {
    const enlace = el("a", { id: "avisos-terceros", target: "_blank", rel: "noopener", textContent: tx("Third-party notices", "Avisos de terceros") });
    enlace.href = "./THIRD_PARTY_NOTICES.txt";
    const r = el("div", { className: "ajuste info" }, datos([[tx("Version", "Versión"), version], [tx("Licences", "Licencias"), enlace]])); r.dataset.id = "info.motor";
    return bloque("motor", tx("Engine", "Motor"), undefined, r);
  }
  cadaVisible(() => { for (const x of infos) x.pintar(); }, 1000, { activo: () => dlg.open });
  const conAjustes = () => CATEGORIAS.filter((c) => [...lista.querySelectorAll<HTMLFieldSetElement>("fieldset")].some((fs) => categoriaDe(fs.dataset.grupo ?? "") === c.id && !fs.hidden)).map((c) => c.id);
  /** Pressing a tab or a heading: the category it names opens (a folded heading pressed again folds it). */
  const pulsar = (c: string) => {
    const buscando = busqueda.trim() !== "";
    categoria = buscando ? c : categoriaTrasPulsar(modo, categoria, c); // the heading of a result opens its category, never folds it
    busqueda = ""; buscar.value = ""; anunciar(""); mostrar();
    if (modo === "pestanas") { pag.scrollTop = 0; if (buscando) $(`ajustes-tab-${c}`)?.focus(); } // that heading is gone with the search
    else if (categoria) $(`ajustes-cab-${c}`)?.scrollIntoView({ block: "nearest" });
  };
  // U16B: what the settings file reads and writes on this page (voice volume, the player's own keys)
  const puertosFichero = {
    voz: { leer: () => Number(a.get("sonido.voz")), poner: (n: number) => { const r = a.set("sonido.voz", n); return r.ok ? { ok: true } : { ok: false, why: r.issues[0].message }; } },
    teclas: {
      suyas: () => teclas.suyasTodas(), restablecer: () => teclas.restablecer(),
      asignar: (id: string, clave: string, destino?: Readonly<Record<string, string>>) => {
        const r = teclas.asignar(id, clave);
        // An exported swap is a cycle: neither key can be assigned first. Only swap if the file asks for both sides.
        if (!r.ok && r.conflicto && destino?.[r.conflicto] === teclas.principal(id)) return teclas.intercambiar(id, clave);
        return r;
      },
    },
  };
  /** «Edit interface»: the editor of bars and windows, said apart from building in the world. */
  const filaEditar = (id: string): HTMLButtonElement => acceso({ id, icono: ICONO_DE_INDICE["ir-editar"], nombre: tx("Edit interface", "Editar interfaz"), cerrar, ir: () => { if (!flotante()) ventanas.cerrarTodas(); edicion.portada(); } });
  function pintarSalidas(): void {
    const keys = $("teclas-abrir"), movil = (html.dataset.aparato ?? "").startsWith("movil"); // a phone names no key
    salidas.replaceChildren(
      ...(keys && !movil ? [acceso({ id: "ajustes-ir-teclas", icono: ICONO_DE_INDICE["ir-teclas"], nombre: tx("Controls and keys", "Controles y teclas"), tecla: teclas.etiqueta("ayuda"), cerrar, ir: () => keys.click() })] : []),
      ...(edicion.disponible ? [filaEditar("ajustes-ir-editar")] : []));
  }
  const construir = () => {
    const fss = [...a.grupos().map(grupoDom), ...infos.map((x) => x.bloque()), bloqueMotor(), fieldsetFichero({ puertos: puertosFichero, anunciar: (t) => anunciar(t) })];
    // one section per category: its heading (a button, shown only as a folded section) and its groups
    const secciones = CATEGORIAS.map((c) => {
      const sec = el("section", { className: "cat" }), cu = el("div", { className: "cat-cuerpo", id: `ajustes-cat-${c.id}` });
      const cab = filaCasa({ icono: c.icono, nombre: c.nombre, va: true, datos: { cat: c.id }, alPulsar: () => pulsar(c.id) });
      sec.dataset.cat = c.id; cab.classList.add("cat-cab"); cab.id = `ajustes-cab-${c.id}`; cab.setAttribute("aria-controls", cu.id); cab.setAttribute("aria-expanded", "false");
      cu.setAttribute("role", "region"); cu.setAttribute("aria-labelledby", cab.id);
      const suyos = fss.filter((fs) => categoriaDe(fs.dataset.grupo ?? "") === c.id);
      if (suyos.length === 1) suyos[0].querySelector("legend")?.classList.add("solo-lector"); // the page's title already says it
      cu.append(...suyos);
      sec.append(cab, cu);
      return sec;
    });
    // a rebuild while the window is open (a piece that arrives late, another language) keeps the control in use and the scroll
    const activo = document.activeElement, enUso = activo && (lista.contains(activo) || nav.contains(activo)) ? activo.id : "", alto = pag.scrollTop;
    const enTecla = activo && lista.contains(activo) ? activo.closest<HTMLElement>("[data-accion]")?.dataset.accion : undefined;
    lista.replaceChildren(...secciones);
    tiras.replaceChildren(...CATEGORIAS.map((c) => {
      const b = filaCasa({ nombre: c.nombre, va: true, datos: { cat: c.id }, alPulsar: () => pulsar(c.id) }); b.id = `ajustes-tab-${c.id}`;
      b.setAttribute("role", "tab"); b.setAttribute("aria-controls", "ajustes-grupos"); b.setAttribute("aria-selected", "false"); b.tabIndex = -1;
      return b;
    }));
    const fsI = lista.querySelector<HTMLElement>('fieldset[data-grupo="interfaz"]');
    pintarIzquierda(); pintarSalidas(); pintarNada();
    if (fsI) fsI.insertBefore(filaEditar("ajustes-editar-interfaz"), fsI.querySelector(".ajuste"));
    // the fieldsets start hidden for categories without visible settings: decide with what is there, then show
    for (const fs of lista.querySelectorAll<HTMLFieldSetElement>("fieldset")) fs.hidden = !fs.querySelector(".ajuste:not([hidden])");
    categoria = categoriaInicial(modo, conAjustes(), categoria);
    aplicarModo();
    mostrar();
    pag.scrollTop = alto;
    if (enTecla) lista.querySelector<HTMLElement>(`[data-accion="${CSS.escape(enTecla)}"] .suya-boton`)?.focus({ preventScroll: true }); else if (enUso) $(enUso)?.focus({ preventScroll: true });
  };
  // roving focus on the strip: the arrow keys move between the tabs and open the one reached (a game's options menu)
  tiras.addEventListener("keydown", (e) => {
    const ids = [...tiras.querySelectorAll<HTMLButtonElement>("button")].filter((b) => !b.hidden).map((b) => b.dataset.cat!);
    const act = (document.activeElement as HTMLElement | null)?.dataset?.cat ?? categoria;
    const sig = pestanaSiguiente(ids, act, e.key);
    if (!sig) return;
    e.preventDefault(); anunciar(""); categoria = sig; busqueda = ""; buscar.value = ""; mostrar(); pag.scrollTop = 0;
    tiras.querySelector<HTMLButtonElement>(`button[data-cat="${sig}"]`)?.focus();
  });
  // turning the phone or resizing the window changes tabs <-> folded sections without losing the open category
  let editable = edicion.disponible;
  addEventListener("resize", () => {
    const cambio = aplicarModo(), ahora = edicion.disponible; // the editor's own width limit is not the window's layout limit
    if (cambio) categoria = categoriaInicial(modo, conAjustes(), categoria);
    if (cambio || ahora !== editable) { editable = ahora; pintarSalidas(); mostrar(); }
  });
  // Confirm in place. Leaving the question, closing the book or pressing Escape never commits it.
  const descartar = () => { pregunta.hidden = true; acciones.hidden = !!busqueda.trim(); pregunta.replaceChildren(); };
  pregunta.addEventListener("focusout", (e) => { if (!pregunta.contains(e.relatedTarget as Node | null)) descartar(); });
  function preguntar(origen: HTMLElement, seccion?: string): void {
    anunciar("");
    const nombre = seccion && nombreCat(seccion);
    const texto = !seccion ? tx("Reset all settings and keys to their defaults?", "¿Restablecer todos los ajustes y teclas de serie?")
      : seccion === "controles" ? tx("Reset controls and keys to their defaults?", "¿Restablecer los controles y las teclas de serie?")
      : tx(`Reset only the settings in «${nombre}»?`, `¿Restablecer solo los ajustes de «${nombre}»?`);
    const volver = () => { descartar(); origen.focus(); };
    const cancelar = botonCasa(tx("Cancel", "Cancelar"), { alPulsar: volver });
    const aceptar = botonCasa(tx("Reset", "Restablecer"), { tipo: "primario", alPulsar: () => {
      volver();
      if (!seccion || seccion === "controles") teclas.restablecer();
      if (!seccion) a.restablecer();
      else for (const x of a.lista()) if (categoriaDe(x.grupo) === seccion) a.restablecer(x.id);
      anunciar(seccion ? tx(`Section reset: ${nombreCat(seccion)}.`, `Sección restablecida: ${nombreCat(seccion)}.`) : tx("Settings and keys reset.", "Ajustes y teclas restablecidos."));
    } });
    pregunta.setAttribute("aria-label", texto);
    pregunta.replaceChildren(nota(texto), botonera(cancelar, aceptar));
    acciones.hidden = true; pregunta.hidden = false;
    capa({ id: "ajustes-pregunta", rango: RANGO.modal, abierta: () => !pregunta.hidden && !!dlg?.open, cerrar: volver });
    cancelar.focus(); pregunta.scrollIntoView({ block: "nearest" });
  }
  pagina.addEventListener("click", () => preguntar(pagina, categoria));
  todo?.addEventListener("click", () => preguntar(todo));
  construir();
  alCambiarIdioma(() => { for (const x of infos) x.pintar(); construir(); }); // the window follows the language at once (tabs, group names, reset buttons)
  // any change (the menu, an agent, the B key, a preset, a capability that arrived) updates the controls in place
  a.alCambiar((id) => {
    const s = a.lista().find((x) => x.id === id), fil = lista.querySelector<HTMLElement>(`.ajuste[data-id="${id}"]`);
    if (!s) return;
    if (!fil) { construir(); return; } // a setting declared later
    const c = $(cid(id));
    if (c instanceof HTMLInputElement && c.type === "checkbox") c.checked = s.valor === true;
    else if (c instanceof HTMLInputElement || c instanceof HTMLSelectElement) { if (c.value !== String(s.valor)) c.value = String(s.valor); }
    if (c instanceof HTMLInputElement && c.type === "range") { c.setAttribute("aria-valuetext", textoValor(s)); const out = $(`${cid(id)}-v`); if (out) out.textContent = textoValor(s); }
    mostrar();
  });

  const enXR = () => view.vr.active || view.ar.state !== "off";
  let volverA: HTMLElement | null = null;
  // on a computer the window floats over the world (not modal) and moves by its head (arrastrar.ts: the three layers of where it sits); a phone keeps the modal sheet
  const asa = dlg.querySelector<HTMLElement>(".cabecera");
  const mover = asa ? hacerArrastrable(dlg, asa, "numinia.panel.ajustes", flotante) : null;
  function abrir(): boolean {
    if (!dlg || dlg.open || enXR()) return !!dlg?.open;
    if (!estiloListo) { pideAbrir = true; return true; }
    ventanas.turno("ajustes"); // Settings is a section of the book: it takes the place of the one that was open
    volverA = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const vuelta = destinoDeVuelta(), esc = dlg.querySelector<HTMLElement>(".mc-esc"); // closing goes back to the menu that opened it: the foot says so
    if (esc) esc.title = vuelta ? tx(`Back to: ${vuelta}`, `Volver a: ${vuelta}`) : "";
    if (busqueda) { busqueda = ""; buscar.value = ""; anunciar(""); mostrar(); } // last time's search is not this time's
    for (const x of infos) x.pintar();
    pintarSalidas();
    if (aplicarModo()) { categoria = categoriaInicial(modo, conAjustes(), categoria); mostrar(); }
    if (mover && flotante()) { dlg.show(); ventanas.abrio("ajustes"); mover.recolocar(true, ventanas.abiertas().includes("libro")); } // shown first: the spot needs its real size; over the book it stays centred
    else { // modal, over what was open: closing it goes back there, so that is not closed
      ventanas.abrio("ajustes"); mover?.centrar();
      try { dlg.showModal(); } catch { dlg.setAttribute("open", ""); }
    }
    boton!.setAttribute("aria-expanded", "true");
    titulo?.focus(); // a quiet start: the dialog's name is read, nothing changes by accident; Tab walks the settings
    return true;
  }
  const devolverFoco = (): void => {
    if (!volverA || volverA === document.body) return; // opened from the world: the keys go back to it
    if (aLaVista(volverA)) { volverA.focus(); return; }
    // what opened it is gone (a menu that folded): the window in front now, or the bar
    const detras = ventanas.elemento(ventanas.frente() ?? "")?.querySelector<HTMLElement>("h2[tabindex], button:not([hidden])");
    [detras, $("menu-abrir"), boton].find(aLaVista)?.focus();
  };
  // the focus goes back now: the «close» event is a task later, and a key can arrive before it (O again)
  function cerrar(): void { pideAbrir = false; if (dlg?.open) { dlg.close(); ventanas.cerro("ajustes"); devolverFoco(); } }
  registrarEnPagina({ id: "ajustes", familia: "libro", el: dlg, titulo: () => titulo?.textContent || "ajustes", abierta: () => dlg.open, cerrar });
  dlg.addEventListener("close", () => {
    ventanas.cerro("ajustes");
    boton.setAttribute("aria-expanded", "false");
    const f = document.activeElement; // a close the browser did itself; never take the focus from where it went since
    if (!f || f === document.body || dlg!.contains(f)) devolverFoco();
  });
  // keys typed in the menu never reach the world (W, B, Space…), like escribiendo() for the chat; O closes, Escape too (native)
  dlg.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (retenerTab(dlg, e)) return;
    if (teclas.es(e, "menu") && !e.repeat && !e.altKey && !e.shiftKey && !escribeTexto(e.target)) { e.preventDefault(); cerrar(); }
  });
  dlg.addEventListener("pointerdown", (e) => e.stopPropagation()); // touching the menu never starts the joystick
  // Escape: ventanas.ts closes the window in front (a floating window is not modal, so the browser would not)
  dlg.addEventListener("click", (e) => { // a click on the dimmed page around the panel closes it
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) cerrar();
  });
  $("ajustes-cerrar")?.addEventListener("click", cerrar);
  dlg.addEventListener("close", () => { descartar(); anunciar(""); });
  boton.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  boton.addEventListener("click", () => { if (dlg.open) cerrar(); else abrir(); });
  // O opens this window from anywhere (menu-ajustes.ts); inside it, the listener above closes it
  // hidden in XR (a 3D settings panel inside VR comes later)
  setInterval(() => { const x = enXR(); if (x) cerrar(); if (boton.hidden !== x) boton.hidden = x; }, 250); // runs hidden: XR session state
  return { abrir: () => abrir(), cerrar: () => cerrar(), abierto: () => dlg.open };
}
