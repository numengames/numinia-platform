// The map (J5): a corner minimap and a big map (key M, «Mapa» button) over the zone seen from above, with waypoints
// («Marcar destino»: a column of light in the world and a marker on both maps) and an HTML twin: every marker is also
// a line of text (name, kind, distance and direction in words) with real buttons, for keyboards, screen readers and
// agents. Phones stay cool: the minimap is a 2D canvas redrawn only when what it shows changed, at most 5 times a
// second, and it never keeps the 3D page drawing (view.busy() does not know it exists).
// Markers come from sources (you, the people this page receives, the features' cards with `at`, the misiones contract,
// the waypoint, an adventure's own) and look as their kind says in a registry (packages/client/src/mapa.ts). Both are
// open: `__numinia.mapa.registrar(...)`, `.rol(...)`, `.fuente(...)`. Recipe: docs/entregas/mapa.md.
// U14: a world whose environment says `mapa.corte` (m) is drawn as a floor plan on both maps: the zone's picture cut at
// that height (view.cenital) as the minimap's background too, and the cut's walls and columns as lines over it. The
// picture is made when the minimap first needs it, then again only when the zone changes (at most every IMAGEN_MS),
// never in XR (this clock keeps the markers up to date there for the VR panel, J13c, but draws nothing); until it exists, the minimap draws only what stands under the cut.
// Map v2.2: by default the zone is drawn as a PAINTED old map (mapa-pintado.ts: flat tones of the house palette, soft ink
// outlines, repainted at the screen's own resolution so a zoom never shows pixels; `mapa.estilo: "foto"` keeps the render as it
// comes), the kinds are the house icons in round badges, people are dots, and the filter is ONE list in a panel apart
// (the magnifying glass), grouped by kind.
// The parts: mapa-fuentes (sources), mapa-viaje (destination), mapa-mini, mapa-ventana, mapa-grande + mapa-imagen +
// mapa-etiquetas (the big drawing), mapa-gestos, mapa-detalle, mapa-lista, mapa-filtro; mapa-logica is the pure arithmetic.
import { crearLimitador, crearRegistro, reunir, vueltaDelMapa, vrNecesitaMapa, contar, firma, quienDeAgente } from "../../packages/client/src/mapa.ts";
import type { Marcador, Fuente, Vista } from "../../packages/client/src/mapa.ts";
import { bajoElCorte } from "../../packages/render/src/corte.ts";
import { MARCA_IA } from "../../packages/instance/src/identidad.ts";
import { CAPAS, capasActivas, filtrar, leerCapas, leerMapa, textoCapas, CLAVE_CAPAS, encuadre, agrupar } from "../../packages/client/src/mapa-interes.ts";
import type { Capas } from "../../packages/client/src/mapa-interes.ts";
import "./iconos-mapa.ts"; // the map's own icons, only in this lazy chunk
import { crearDialogo, anunciar } from "./paneles.ts";
import { abrirLibroEn, cerrarLibro, libroEnSeccion } from "./libro-contexto.ts";
import { alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { tituloDe } from "../../packages/render/src/menu-secciones.ts";
import { estadoInicial, type HostMapa, type Elegido } from "./mapa-contexto.ts";
import { leerTema } from "./mapa-tema.ts";
import { lienzo } from "./mapa-dom.ts";
import { crearFuentes } from "./mapa-fuentes.ts";
import { crearViaje } from "./mapa-viaje.ts";
import { montarMini } from "./mapa-mini.ts";
import { armarVentana } from "./mapa-ventana.ts";
import { paginasMapa } from "./mapa-paginas.ts";
import { crearLeyenda } from "./mapa-leyenda.ts";
import { leer } from "./piezas.ts";
import { crearImagen } from "./mapa-imagen.ts";
import { crearEtiquetas } from "./mapa-etiquetas.ts";
import { crearGrande } from "./mapa-grande.ts";
import { crearDetalle } from "./mapa-detalle.ts";
import { crearLista } from "./mapa-lista.ts";
import { crearFiltro } from "./mapa-filtro.ts";
import { montarGestos } from "./mapa-gestos.ts";
import "./mapa.css";

export type { HostMapa } from "./mapa-contexto.ts";
export { temaMapa } from "./mapa-tema.ts";

const PASO_MS = 200;               // the minimap looks 5 times a second; it draws only when the picture changed
const TEXTO_MS = 2000;             // the minimap's text twin, at most every 2 s
const LISTA_MS = 1000;             // the big map's list, at most once a second while open
const ESTABLE_MS = 1500, ESPERA_MAX_MS = 10_000; // E4: a cut world's minimap picture waits until the zone stood still this long (at most ESPERA_MAX_MS)
const IMAGEN_PINTADA_MS = 30_000; // Map v2.2: a painted (not cut) world's minimap picture is regenerated at most this often while the big map is closed

export function montarMapa(h: HostMapa) {
  const reg = crearRegistro();
  const mundo = leerMapa(h.mundo).mapa; // Map v2: the world's declared points and decoration
  const estilo = mundo?.estilo ?? "pintado"; // Map v2.2: how the zone is drawn (default: a painted old map)
  const pintado = estilo !== "foto"; // the painted look
  const paleta = leerTema(estilo === "pintado-noche"), papelCss = `rgb(${paleta.papel.join(",")})`;
  const fuentes = new Map<string, Fuente>();
  const est = estadoInicial(); // what the parts share and change
  let fallos: string[] = [];
  // Map v2: the layers (legend toggles), remembered per browser
  let capas: Capas = capasActivas(null);
  try { capas = leerCapas(localStorage.getItem(CLAVE_CAPAS)); } catch { /* no storage: defaults */ }
  const refiltrar = (): void => { est.ultimos = filtrar(est.todos, capas); };

  // AGW-007/J5: the server is the one that ever adds the IA marker to a name — a client that sees it may
  // trust it. Groups AI inhabitants and organization agents apart from people on the map and its list.
  const esIA = (nombre: string): boolean => nombre.endsWith(MARCA_IA);
  const origen = crearFuentes({ h, reg, est, fuentes, mundo, esIA });
  const { mirar } = origen;
  const alBordeDe = (tipo: string) => reg.tipo(tipo).alBorde;
  // E4: one array kept between draws (the minimap sorts five times a second while you walk); sort is stable, as before
  const ordenados: Marcador[] = [], porOrdenDe = (a: Marcador, b: Marcador) => reg.tipo(a.tipo).orden - reg.tipo(b.tipo).orden;
  const porOrden = (ms: readonly Marcador[]): Marcador[] => { ordenados.length = 0; for (const m of ms) ordenados.push(m); return ordenados.sort(porOrdenDe); };

  // ---------- the waypoint ----------
  const limMini = crearLimitador(PASO_MS), limGrande = crearLimitador(PASO_MS);
  /** 07-12: a trip closes the window (the book on its Map page, or the dialog where there is no book) so you SEE the light take you. */
  function cerrarVentana(): void {
    if (panel.abierto) panel.cerrar();
    if (libroEnSeccion("mapa")) cerrarLibro();
  }
  function cambio(): void { limMini.forzar(); limGrande.forzar(); est.listaT = -Infinity; pintarDetalle(); }
  const viaje = crearViaje({ h, est, anunciar, cerrarVentana, pintarDetalle: () => pintarDetalle(), cambio });
  const { irA, irAndando, andandoTermino, volver, marcarDestino, quitarDestino, comprobarLlegada } = viaje;

  // ---------- minimap (corner) ----------
  const bMapa = document.createElement("button"); bMapa.type = "button"; bMapa.id = "minimapa-abrir";
  const mm = montarMini({ reg, est, limMini, pintado, bMapa, porOrden, anunciar, alternar: () => panel.alternar(), abrirFiltro: (desde) => filtro.abrir(desde) });
  const { mini, bAbrir } = mm;

  // ---------- big map (dialog) ----------
  // 07-12: «salen dos mapas distintos». The map lives in ONE place: the traveller's book, on its Map page (libro-mapa.ts lends it
  // this drawing, the detail card and the list). The dialog below stays only as the holder of those pieces, and as the way out on a page
  // that has no book (a test page): M, the minimap and `abrir()` open the book; M again closes it.
  const panel = crearDialogo({ id: "mapa-grande", titulo: () => tituloDe("mapa"), tecla: "KeyM", accion: "mapa", boton: bMapa, alAbrir: () => { devolver(); abrirGrande(); }, alCerrar: () => { arrastre.clear(); } });
  const ventana = armarVentana({
    est, vivo: () => vivo(), irAlPunto: (m) => irAlPunto(m), marcarDestino,
    alBuscar: () => { est.listaT = -Infinity; pintarLista(); }, avisar: anunciar,
  });
  const { zonaLienzo, gCanvas, gMas, gMenos, gCentro, gFiltro, estadoImagen, detalle, sitios, hLista, busqueda, buscar, lista } = ventana;
  const reserva = paginasMapa(panel.cuerpo);
  const { leyenda, cabecera, aventura, pintar: pintarLeyenda } = crearLeyenda(h, est, ponerCapa);
  function colocar(plano: HTMLElement, ficha: HTMLElement, marcas?: HTMLElement): void {
    plano.append(cabecera, zonaLienzo); ficha.append(detalle, aventura, sitios);
    marcas?.append(leyenda, hLista, busqueda, lista);
  }
  colocar(reserva.lienzo, reserva.detalle, reserva.lista);
  // The traveller's book (libro-mapa.ts) borrows the drawing, the detail card and the list for its page: same canvas, same picks, same
  // rows. If something opens the dialog (only a page with no book), the dialog takes them back first (`alAbrir`).
  let prestado = false;
  const enLibro = (): boolean => libroEnSeccion("mapa");
  // alive = somebody can see it: the dialog, or the book showing its Map page (a closed book keeps the page mounted: no redraws then)
  const vivo = (): boolean => panel.abierto || (prestado && enLibro());
  function devolver(): void { if (!prestado) return; prestado = false; colocar(reserva.lienzo, reserva.detalle, reserva.lista); }
  function prestar(lienzoDestino: HTMLElement, detalleDestino: HTMLElement, listaDestino?: HTMLElement): { soltar(): void; grupos(): { id: string; activa: boolean; total: number }[] } {
    if (panel.abierto) panel.cerrar();
    prestado = true; colocar(lienzoDestino, detalleDestino, listaDestino);
    abrirGrande();
    return { soltar: () => { if (prestado && zonaLienzo.parentElement === lienzoDestino) devolver(); }, grupos: () => agrupar(est.todos, capas).map((g) => ({ id: g.id, activa: g.activa, total: g.total })) };
  }
  const panelAbrir = panel.abrir.bind(panel);
  function abrirVentana(): void {
    if (enLibro() || panel.abierto) return;
    const yaMontado = prestado; // the book kept its Map page mounted: it must look at where you are NOW
    for (const d of document.querySelectorAll<HTMLDialogElement>("dialog[open]:modal")) d.close(); // a modal dialog would leave the book inert; the floating windows (the Bag…) stay open next to it (ventanas.ts)
    if (!abrirLibroEn("mapa")) { panelAbrir(); return; } // no book on this page: the dialog, as before
    if (yaMontado && enLibro()) abrirGrande();
    marcarBoton();
  }
  /** M, the minimap and the verbs all land here: closed → open the book on «Mapa»; open → close it. */
  panel.abrir = abrirVentana;
  panel.alternar = () => { if (enLibro()) cerrarLibro(); else if (panel.abierto) panel.cerrar(); else abrirVentana(); };
  const marcarBoton = (): void => { const a = String(enLibro() || panel.abierto); bMapa.setAttribute("aria-expanded", a); bAbrir.setAttribute("aria-expanded", a); };
  bMapa.setAttribute("aria-controls", "libro");
  { const l = document.getElementById("libro"); if (l && typeof MutationObserver === "function") new MutationObserver(marcarBoton).observe(l, { attributes: true, attributeFilter: ["hidden"] }); }
  const lg = lienzo(gCanvas);
  const gv: Vista = { cx: 0, cz: 0, escala: 3, giro: 0, ancho: 1, alto: 1 };
  let pedido = 0;
  const pedir = () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; pintarGrande(); }); };
  const arrastre = new Map<number, { x: number; y: number }>();
  const img = crearImagen({ h, est, gv, pintado, paleta, papelCss, estadoImagen, limMini, limGrande, vivo, pedir });
  const pintarGrande = crearGrande({ reg, est, gv, lg, pintado, img, porOrden, etiquetas: crearEtiquetas({ reg, est, gv, pintado }), vivo, pedir });
  const pintarDetalle = crearDetalle({ h, reg, est, detalle, viaje, cerrarVentana });

  function abrirGrande(): void {
    Object.assign(paleta, leerTema(estilo === "pintado-noche"));
    lg.ajustar();
    const { yo, puntos } = est;
    if (yo) { gv.cx = yo.x; gv.cz = yo.z; }
    gv.escala = Math.min(lg.ancho, lg.alto) / 82;
    // Map v2: with declared places the map opens on all of them (you included), not on your feet
    const pts = [...puntos, ...(yo ? [yo] : [])], fit = puntos.length ? encuadre(pts, lg.ancho, lg.alto, 56, 0.8, 6) : null;
    if (fit) { gv.cx = fit.cx; gv.cz = fit.cz; gv.escala = fit.escala; }
    est.listaT = -Infinity; limGrande.forzar();
    void img.generar(true);
    pintarGrande(); pintarLista(); pintarDetalle();
  }
  function elegir(m: Elegido | null, centrar = false): void {
    est.elegido = m;
    if (m && centrar) { gv.cx = m.x; gv.cz = m.z; }
    const paginas = gCanvas.closest<HTMLElement>(".lb-mapa-cuerpo");
    if (paginas) leer(paginas);
    pintarDetalle(); pedir();
    if (centrar) detalle.querySelector<HTMLButtonElement>("button:not(.volver)")?.focus();
    const ia = quienDeAgente(m); if (ia !== null) h.alAgente?.(ia);
  }

  const pintarMarcas = crearLista({ h, reg, est, lista, hLista, buscar, viaje, elegir, pedir });
  let conPasos = false;
  function pintarLista(): void {
    pintarLeyenda(capas, prestado, fallos.length > 0); pintarMarcas();
    const hayPasos = est.ultimos.some(m => m.tipo === "objetivo");
    if (hayPasos !== conPasos && !est.elegido) pintarDetalle();
    conPasos = hayPasos;
  }
  alCambiarIdioma(() => { est.puntos = origen.nombrarPuntos(); limMini.forzar(); limGrande.forzar(); est.listaT = -Infinity; pedir(); }); // MAP2: names follow the language (runs once now; declared here so everything it touches exists)

  // Map v2.2: the filter — ONE list in a panel apart (like an MMO's «Tracking»): a single column grouped by kind, each group a heading
  // with its switch and its count and, under it, what there is of that kind (a click shows it on the map; the pin sets it as destination).
  // The choice is remembered per browser. The same filter drives the minimap, the big map and the big map's list.
  function ponerCapa(id: string, si: boolean): void {
    if (capas[id] === si) return;
    capas = { ...capas, [id]: si };
    try { localStorage.setItem(CLAVE_CAPAS, textoCapas(capas)); } catch { /* private mode: it lasts until you leave */ }
    refiltrar(); limMini.forzar(); limGrande.forzar(); est.textoT = -Infinity; est.listaT = -Infinity;
    pedir(); pintarLista(); filtro.pintar();
  }
  const filtro = crearFiltro({ reg, est, capas: () => capas, ponerCapa, irAlPunto, marcarDestino });
  /** A click in the list: show it on the big map (opening it if need be), centred and picked. */
  function irAlPunto(m: Marcador): void {
    filtro.cerrar();
    if (!vivo()) abrirVentana();
    elegir({ id: m.id === "destino" && est.destino ? est.destino.id : m.id, nombre: m.nombre, tipo: m.tipo, x: m.x, z: m.z, detalle: m.detalle }, true);
    gv.escala = Math.max(gv.escala, 3); pedir();
  }
  gFiltro.addEventListener("click", () => filtro.abrir(gFiltro));

  montarGestos({ est, gv, arrastre, gCanvas, gMas, gMenos, gCentro, elegir, pedir });
  if (typeof ResizeObserver === "function") new ResizeObserver(() => { if (vivo() && lg.ajustar()) pedir(); }).observe(zonaLienzo);

  let huellasV = NaN, vCambioT = -Infinity, pedidaT = NaN;
  // ---------- the clock: 5 looks per second; draws only what changed ----------
  let vueltas = 0, ocultas = 0, quietas = 0, msLeer = 0;
  // J13d: `rancio` = the clock skipped the read (a headset, nobody reading the markers): what `ultimos` holds is old. Whoever reads the markers
  // next (the VR menu painting, an agent, a check) gets ONE read first, so «fresh on open» needs no help from the menu.
  let rancio = false;
  const fresco = (): void => { if (rancio && !document.hidden) { mirar(); leerDatos(); } };
  setInterval(() => { // runs hidden: XR data and the destination watch; the drawing is already skipped when hidden
    const xr = h.view.vr.active || h.view.ar.state !== "off";
    if (mini.hidden !== xr) mini.hidden = xr; // the corner minimap is not drawn in XR (the wrist panel has its own, J13b)
    // J13c: in XR the DATA keeps following the world (the VR panel's «Mapa» reads `ultimos`: cheap, nothing is drawn);
    // only the drawing below stays stopped, as does everything while the tab is hidden. J13d: and the data is read only while the VR menu is
    // open on a section that uses markers (`vrNecesitaMapa`); with the menu closed the look only watches the destination.
    const hecho = vueltaDelMapa({ oculta: document.hidden, xr, leerEnXR: vrNecesitaMapa(h.view.vr.menu), mirar: () => { mirar(); return !!est.yo; }, leer: leerDatos, dibujar: dibujarVuelta, vigilar: vigilarDestino });
    if (hecho === "quieta") { rancio = true; quietas++; }
    if (hecho === "oculta" || hecho === "datos" || hecho === "quieta") ocultas++;
  }, PASO_MS);
  function vigilarDestino(): void { if (est.destino) { mirar(); comprobarLlegada(); } }
  function leerDatos(): void {
    if (!est.yo) return;
    const t0 = performance.now();
    vueltas++; rancio = false;
    const r = reunir(fuentes); est.todos = r.marcadores; fallos = r.fallos; refiltrar();
    comprobarLlegada();
    msLeer += performance.now() - t0;
  }
  function dibujarVuelta(): void {
    const ahora = performance.now();
    const v = h.view.cenitalVersion?.() ?? 0, c = h.view.mapaCorte?.() ?? 0;
    if (v !== huellasV || c !== est.corte) {
      if (c !== est.corte) est.imagenV = NaN; // U14: another cut is another picture
      huellasV = v; est.corte = c; est.huellas = h.view.huellas?.() ?? []; est.huellasBajas = bajoElCorte(est.huellas, est.corte); vCambioT = ahora;
      limMini.forzar(); limGrande.forzar();
    }
    // U14: a cut world's minimap shows the zone's picture: made the first time, then only when the zone changed (at
    // most every IMAGEN_MS). Never in XR: this clock returns above while it lasts. E4: and only once the zone has stood
    // still for ESTABLE_MS (or waited ESPERA_MAX_MS): reading the picture back waits for the GPU (≈0,2-0,4 s of a
    // frozen page in software GL), and while the models arrive the zone changes every look — the TRG26 template made
    // two pictures on entering, the first without its models; now one.
    // Map v2.2: a painted world's minimap wants the picture too (not only a cut world's): made once the zone stands still, then
    // again when it changed, but not more than every IMAGEN_PINTADA_MS while the big map is closed (cool phones)
    if ((est.corte > 0 || (pintado && (!est.imagen || ahora - est.imagenT >= IMAGEN_PINTADA_MS))) && v !== est.imagenV) {
      if (Number.isNaN(pedidaT)) pedidaT = ahora;
      if (ahora - vCambioT >= ESTABLE_MS || ahora - pedidaT >= ESPERA_MAX_MS) { pedidaT = NaN; void img.generar(false); }
    }
    if (mm.ajustar()) limMini.forzar();
    const vm = mm.vista(), { ultimos } = est;
    if (limMini.debe(ahora, `${firma(vm, ultimos, alBordeDe)}|${huellasV}|${est.imagenes}`)) mm.pintar(vm, ultimos);
    if (ahora - est.textoT >= TEXTO_MS) { est.textoT = ahora; mm.texto(ultimos); }
    if (est.yo) ventana.moverSitios(est.yo);
    if (filtro.abierto()) filtro.pintar(); // the filter list follows the world while it is open (it rebuilds only when its content changed)
    if (vivo()) {
      if (limGrande.debe(ahora, `${firma(gv, ultimos, alBordeDe)}|${huellasV}|${est.imagenes}`)) pintarGrande();
      if (ahora - est.listaT >= LISTA_MS) { est.listaT = ahora; pintarLista(); }
      if (v !== est.imagenV && est.corte <= 0) void img.generar(false);
    }
  }

  return {
    registro: reg,
    /** A kind's look and name (the nearby list, V4, says «Persona», «Objeto»…); unknown kinds look like «otro». */
    tipo: (id: string) => reg.tipo(id),
    /** Add or change a kind of marker (an adventure's own). */
    registrar: (id: string, t: Parameters<typeof reg.registrar>[1]): void => { reg.registrar(id, t); origen.releerFichas(); limMini.forzar(); limGrande.forzar(); },
    /** Draw cards of a role as a kind (E4: the cards are re-read: they are no longer rebuilt every second). */
    rol: (role: string, tipo: string): void => { reg.rol(role, tipo); origen.releerFichas(); limMini.forzar(); limGrande.forzar(); },
    /** Add (or replace) a source of markers: a function returning [{ id, tipo, nombre, x, z, detalle? }]. */
    fuente(id: string, f: Fuente): void { fuentes.set(id, f); limMini.forzar(); },
    quitarFuente(id: string): void { fuentes.delete(id); limMini.forzar(); },
    /** What the map knows right now (for checks and agents): markers, counts by kind, sources that failed. */
    marcadores: (): readonly Marcador[] => { fresco(); return est.ultimos; },
    contar: () => { fresco(); return contar(est.ultimos); },
    /** Map v2: counts by kind of everything the sources gave, shown or not; and the layers (switch one: the maps and the list follow at once). */
    contarTodos: () => { fresco(); return contar(est.todos); },
    capas: { estado: (): Capas => ({ ...capas }), poner: (id: string, si: boolean): void => ponerCapa(id, si), ids: (): string[] => CAPAS.map((c) => c.id) },
    fallos: () => { fresco(); return fallos; },
    /** Counts by kind at the last draw of each map, and how often each drew (redraw rate). */
    dibujado: () => ({ mini: { ...est.dibujado.mini }, grande: { ...est.dibujado.grande } }),
    /** `vueltas` = reads of the markers; J13d: `quietas` = looks in a headset that read nothing (nobody was reading), `msLeer` = what the reads cost in all. */
    stats: () => ({ mini: limMini.stats, grande: limGrande.stats, imagenes: est.imagenes, vueltas, ocultas, quietas, msLeer, corte: est.corte }),
    /** C2: go back to where you were before the last «Ir» (false when there is nowhere to go back to). */
    volver, puedeVolver: viaje.puedeVolver,
    /** MIS-257: walk to a marker (or a place of your own) by yourself, as the map's «Ir» does; false when it cannot start. */
    irAndando, andandoTermino,
    /** Rediseño v2 (the VR menu's «Mapa»): go to a marker as the map's own «Ir» does, and whether trips are allowed now. */
    ir: (m: { id: string; nombre: string; x: number; z: number }): void => irA(m), puedeIr: (): boolean => !!h.teletransporte?.activo(),
    abrir: abrirVentana, alternar: () => panel.alternar(), cerrar: cerrarVentana, abierto: () => panel.abierto || enLibro(),
    /** The book's «Mapa» section: draw the map, its detail card and its list inside these elements until `soltar()`. */
    prestar,
    /** The zone's picture: how it was made, what it cost, whether it has something in it (U14: where it was cut and how
     * many segments the cut gave). */
    imagen: () => { const { imagen } = est; return imagen ? { modo: imagen.modo, ms: imagen.ms, partes: imagen.partes, px: imagen.px, conCosas: imagen.conCosas, x0: imagen.x0, z0: imagen.z0, x1: imagen.x1, z1: imagen.z1, error: imagen.error,
      corte: imagen.corte, seccion: (imagen.seccion?.length ?? 0) / 4, cristal: (imagen.cristal?.length ?? 0) / 4 } : null; },
    /** The colour of the zone's picture at a world point ([r, g, b] 0-255), for checks (north must be up). */
    muestra(x: number, z: number): number[] | null {
      const { imagen } = est;
      if (!imagen) return null;
      const px = Math.floor(((x - imagen.x0) / (imagen.x1 - imagen.x0)) * imagen.px), py = Math.floor(((z - imagen.z0) / (imagen.z1 - imagen.z0)) * imagen.px);
      if (px < 0 || py < 0 || px >= imagen.px || py >= imagen.px) return null;
      const i = (py * imagen.px + px) * 4;
      return [imagen.rgba[i], imagen.rgba[i + 1], imagen.rgba[i + 2]];
    },
    destino: () => { const { destino } = est; return destino ? { id: destino.id, nombre: destino.nombre, x: destino.x, z: destino.z } : null; },
    /** Mark a marker (by id) as your destination; again = clear it. N13: or a place of your own ({ id, nombre, x, z }):
     * a photo's link leads you to where the photo was made. */
    marcarDestino(id: string | { id: string; nombre: string; x: number; z: number }): boolean {
      const m = typeof id === "string" ? est.todos.find((x) => x.id === id) : id;
      if (!m) return false; marcarDestino(m); return true;
    },
    quitarDestino: () => quitarDestino("quitado"),
    /** ux2-barra: the minimap's own state (zoom = index into the radii; gira = turns with the camera) and its controls. */
    minimapa: { girar(si: boolean) { mm.ponerGiro(si); }, zoom(i: number) { mm.ponerZoom(i); }, recentrar: mm.recentrar, estado: mm.estado },
  };
}
