// A loose sheet: filters, equipment and numbered slots on the left; one item or capsule on the right.
// The server decides capacity. Only draw while open; bolsa-rejilla.ts maps objects to slots.
// Y2 part 3: ANY object can be moved to another slot (a free one takes it, a held one swaps; the server decides): drag with a mouse, hold
// (~0.3 s) and drag with a finger, or with the keyboard — Enter on the chosen slot lifts it, arrows walk, Enter puts it down, Escape leaves
// it — or the card's «Move» button; agents use the intent `mover`. The pure part (where it may go, what is said) is bolsa-mover.ts.
import { crearDialogo, decirALectores } from "./paneles.ts";
import { icono } from "./iconos.ts";
import { FILTROS, FORMAS_EQUIPO, ICONO_TIPO, SILUETA, accionDe, cuentaFiltro, cuentaTexto, etiquetaHueco, filtrar, lineaTipo, lineaValor, mover, nombreConCuenta, novedades, plano, rarezaDe, tituloFiltro } from "./bolsa-rejilla.ts";
import type { Filtro, Objeto, Zona } from "./bolsa-rejilla.ts";
import { crearSoltar, preguntaSoltar } from "./bolsa-soltar.ts";
import { avisoCogido, avisoDejado, avisoHecho, avisoNoCabe, cumplida, etiquetaDestino, ordenDeSoltar } from "./bolsa-mover.ts";
import type { Destino, Orden } from "./bolsa-mover.ts";
import { lineasDetalle } from "../../features/inventario/ficha.ts";
import { cogibles } from "../../features/cogibles/client.ts"; // OBJ1: what the server put in your hand (a thing of the floor) is listed here too, with its Drop button
import { capsulasPagina } from "../../features/capsulas/pagina.ts"; // CAP2: the «Capsules» tab reads the box the lazy chunk plugs in (empty = no tab)
import { alCambiarIdioma, tx, ligar } from "../../packages/feature/src/idioma.ts";
export { ICONO_TIPO, RAREZA_DE_COLOR, detalleDeCaptura } from "./bolsa-rejilla.ts";

await import("./bolsa-estilo.ts").catch(() => null); // the panel's look (bolsa.css) is in before it is built; under node (the tests) there is no CSS and it does not matter

type Res = { ok: true } | { ok: false; why: string };
type Ctl = { lista(): Objeto[]; resumen(): { objetos: number; portados: number; prestigio: number }; equipar(id: string): Res; desequipar(id: string): Res; soltar(id: string, n?: number): Res; mover(id: string, hueco: number): Res; estado: { ultimoRechazo: string; ultimoRecibido: string; huecos?: number }; alCambiar(fn: () => void): unknown };

import { hoja } from "./bolsa-hoja.ts";
import { boton as control, botonera, cabeza, datos, etiqueta, ic, ilustracion, leer, nota, parrafo, pestanas, vacio, volverALista } from "./piezas.ts";
import { teclas } from "./teclas.ts";
import { el } from "./dom.ts";
import { boundedLoad } from "./bounded-load.ts";
export { resumenTexto, avisarRecibido } from "./inventario-resumen.ts"; // t_45ef2f70: they live apart so the façade can leave this panel out of the start bundle

/** An absent or unknown illustration still has a silhouette in the slot, the card and the drag preview. */
const imagen = (o: Objeto, px: number) => ic(o.icono && icono(o.icono) ? o.icono : ICONO_TIPO[o.tipo], px);

export function montarInventario(c: Ctl, boton: HTMLButtonElement) {
  const FILTRO_CAPSULAS = "capsulas";
  type Vista = Filtro | typeof FILTRO_CAPSULAS;
  let filtro: Vista = "todo";
  const nombre = () => filtro === FILTRO_CAPSULAS ? tx("Capsules", "Cápsulas") : tx("Bag", "Mochila");
  const panel = crearDialogo({ id: "inventario", titulo: nombre, tecla: "KeyI", accion: "bolsa", noConstruyendo: true, boton, alAbrir: () => {
    capsFallo = false; raiz.classList.remove("lb-leyendo"); pintar(true); pintarMano();
    if (filtro !== FILTRO_CAPSULAS) botonDe(foco.zona, foco.i)?.focus({ preventScroll: true });
  } });
  const titulo = panel.dialog.querySelector("h2") as HTMLElement;
  const { raiz, izq, pag, informar: anunciar } = hoja(panel, "bolsa", () => [teclas.etiqueta("bolsa"), tx("Independent of the book", "Independiente del libro"), tx("Drag to the action bar", "Arrastra a la botonera")].filter(Boolean).join(" · "));
  const equipoEl = el("div", { className: "equipo" }), rejilla = el("div", { className: "rejilla" }), ficha = el("div", { className: "ficha-objeto" }), tip = el("div", { className: "bolsa-tip" });
  const tabs = el("div", { className: "bolsa-tabs" }), lista = el("div", { className: "bolsa-lista" }), capsFicha = el("div");
  equipoEl.setAttribute("role", "group"); ligar(equipoEl, "aria-label", "You carry: one weapon and up to three relics", "Llevas contigo: un arma y hasta tres reliquias"); equipoEl.dataset.zona = "equipo";
  rejilla.setAttribute("role", "group"); rejilla.dataset.zona = "bolsa";
  pag.setAttribute("aria-live", "polite"); tip.setAttribute("role", "tooltip"); tip.hidden = true;
  pag.setAttribute("role", "region"); pag.tabIndex = 0; ligar(pag, "aria-label", "Item card", "Ficha del objeto");
  const cuenta = nota(""); cuenta.classList.add("cuenta");
  const pista = nota(""); pista.classList.add("bolsa-pista");
  lista.append(ligar(nota(""), "textContent", "Gear · weapon and three relics", "Equipo · arma y tres reliquias"), equipoEl, cuenta, pista, rejilla);
  // OBJ1: «In your hand» — a thing of the world's floor you took (cogibles: one at a time, drawn in the hand, not in the slots) with the button that lets go
  const mano = el("div", { className: "en-mano" }); mano.hidden = true; mano.setAttribute("role", "group"); ligar(mano, "aria-label", "In your hand", "En tu mano");
  const pintarMano = (): void => {
    const lleva = cogibles.lista().filter((x) => cogibles.mias().includes(x.id));
    mano.hidden = lleva.length === 0;
    if (!lleva.length) { mano.replaceChildren(); return; }
    const filas: HTMLElement[] = [etiqueta(tx("In your hand", "En tu mano"))];
    for (const cosa of lleva) { // COG1: up to two things, one button each
      const b = control(tx("Drop", "Soltar")); b.classList.add("soltar-mano"); b.setAttribute("aria-label", tx(`Drop ${cosa.nombre}`, `Soltar ${cosa.nombre}`));
      b.addEventListener("click", () => { const r = cogibles.soltar(cosa.id); if (!r.ok) anunciar(r.why); });
      filas.push(el("span", { textContent: cosa.nombre, className: "nombre-mano" }), b);
    }
    mano.replaceChildren(...filas);
  };
  cogibles.alCambiar(() => { if (panel.abierto) pintarMano(); });
  capsulasPagina.alCambiar(() => { if (panel.abierto) pintar(true); }); // CAP2: the box changed (a capsule thrown or picked up, the piece switched on or off)
  const verDetalle = () => { leer(raiz); pag.scrollTop = 0; if (unaPagina()) pag.focus(); };
  let capsEl = el("div"); capsEl.hidden = true;
  let capsBolsa: { pintar(): void; cancelar(): void } | null = null, capsPidiendo = false, capsFallo = false; // a failed download waits for the person to open the tab again
  const capsCarga = boundedLoad(() => import("./capsulas-bolsa.ts")), barraCarga = boundedLoad(() => import("./barra-huecos.ts")); // three attempts each, only when the person asks
  const sinBarra = (): void => anunciar(tx("The action bar did not load. Try again, or reload the page.", "La barra de acciones no se ha cargado. Vuelve a intentarlo o recarga la página."));
  let soltadaEnBarra = 0; // the drop that may still land: closing the Bag or dropping again forgets the older one
  const capsPintar = (): void => {
    if (capsBolsa) { capsBolsa.pintar(); return; }
    if (capsPidiendo || capsFallo) return; capsPidiendo = true;
    capsEl.replaceChildren(nota(tx("Loading capsules…", "Cargando cápsulas…")));
    void capsCarga.get().then((m) => {
      const x = m.montarCapsulasBolsa({ pagina: capsulasPagina, anunciar, barra: () => barraCarga.get(), detalle: capsFicha, verDetalle });
      capsEl.replaceWith(x.el); capsEl = x.el; x.el.hidden = filtro !== FILTRO_CAPSULAS; capsBolsa = x; x.pintar();
    }).catch(() => {
      capsPidiendo = false; capsFallo = true;
      const aviso = tx("The Capsules tab did not load. Open it again, or reload the page.", "La pestaña Cápsulas no se ha cargado. Ábrela otra vez o recarga la página.");
      capsEl.replaceChildren(vacio("package", aviso)); if (panel.abierto && filtro === FILTRO_CAPSULAS) anunciar(aviso);
    });
  };
  const vistas = (): readonly Vista[] => capsulasPagina.tipos().length ? [...FILTROS, FILTRO_CAPSULAS] : FILTROS;
  const volver = volverALista(raiz, tx("Back to the list", "Volver a la lista"));
  const unaPagina = () => getComputedStyle(volver).display !== "none"; // includes a landscape phone
  volver.addEventListener("click", () => izq.querySelector<HTMLElement>(filtro === FILTRO_CAPSULAS ? '.lb-fila[aria-current="true"]' : '.hueco.sel')?.focus());
  izq.append(tabs, capsEl, lista, mano); pag.append(volver, ficha, capsFicha); panel.dialog.appendChild(tip);

  let firma = "", sel: string | null = null, foco: { zona: Zona; i: number } = { zona: "bolsa", i: 0 }, parpadean = new Set<string>(), arrastrado = false;
  let cogido: string | null = null; // Y2 part 3: the object lifted with the keyboard (or the card's button), waiting for a slot
  let enBarra: string | null = null; // BAR1: the object whose card shows the slot numbers of the action bar («Put on the bar»: the keyboard and touch twin of dragging it there)
  let esperando: { o: Objeto; orden: Orden } | null = null; // the order sent; said aloud when the server's new list shows it done
  const antes = new Map<string, number>();
  // «Soltar» a weapon or a relic asks first (bolsa-soltar.ts); the question is an inline choice in the card, so it also reads in VR
  const soltar = crearSoltar((id, n) => c.soltar(id, n), anunciar, () => pintar(true));
  let hueco: { zona: Zona; i: number; o: Objeto | null }[] = [];
  const botonDe = (zona: Zona, i: number): HTMLButtonElement | null => (zona === "equipo" ? equipoEl : rejilla).children[i] as HTMLButtonElement | null ?? null;

  const casilla = (zona: Zona, i: number, o: Objeto | null): HTMLButtonElement => {
    const b = el("button", { className: `hueco${o ? "" : " vacio"}${zona === "equipo" ? " eq" : ""}${o && parpadean.has(o.id) ? " nuevo" : ""}${o && o.id === sel ? " sel" : ""}${o && o.id === cogido ? " cogido" : ""}` }); // i18n-ok: CSS class names, not text
    b.type = "button"; b.dataset.zona = zona; b.dataset.i = String(i); if (o && o.id === cogido) b.dataset.escPropio = "1"; // the lifted object takes Escape (puts it down) before the panel closes
    b.setAttribute("aria-label", cogido ? etiquetaDestino(o, i, zona) : etiquetaHueco(o, i, zona)); b.tabIndex = foco.zona === zona && foco.i === i ? 0 : -1;
    if (o) {
      b.dataset.id = o.id; b.dataset.r = rarezaDe(o); b.setAttribute("aria-pressed", String(o.id === sel));
      b.dataset.arrastrable = "1"; // Y2 part 3: every object can be moved (weapons and relics also between the bag and the equipment)
      b.append(imagen(o, 20));
      if (o.n > 1) { const n = el("span", { textContent: `×${o.n}`, className: "n", title: nombreConCuenta(o) }); n.setAttribute("aria-hidden", "true"); b.appendChild(n); }
    } else {
      if (!cogido) b.setAttribute("aria-disabled", "true");
      if (zona === "equipo") { b.append(ic(SILUETA[FORMAS_EQUIPO[i]], 20)); b.title = FORMAS_EQUIPO[i] === "arma" ? tx("Weapon", "Arma") : tx("Relic", "Reliquia"); }
      else b.textContent = String(i + 1);
    }
    return b;
  };
  const tarjeta = (): void => {
    const o = hueco.find((h) => h.o?.id === sel)?.o ?? null, r = c.resumen();
    if (!o) {
      const hay = hueco.some((h) => h.o);
      ficha.replaceChildren(hay ? vacio("backpack", tx("Choose an item", "Elige un objeto"), tx("Press a slot or use the arrow keys and Enter.", "Pulsa un hueco o usa las flechas e Intro."))
        : r.objetos ? vacio("backpack", tx("No matches", "No hay objetos de este tipo"), tx("Choose All to see your items.", "Elige Todo para ver tus objetos."))
        : vacio("backpack", tx("Your backpack is empty", "Tu mochila está vacía"), tx("What you receive on adventures or catch while fishing will appear here.", "Aquí aparecerá lo que recibas en tus aventuras o consigas al pescar.")));
      return;
    }
    const acc = accionDe(o);
    const tipo = !acc ? lineaTipo(o) : o.portado ? tx(`Equipped ${lineaTipo(o)}`, `${lineaTipo(o)} equipada`) : tx(`Stored ${lineaTipo(o)}`, `${lineaTipo(o)} guardada`);
    const partes = [ilustracion(imagen(o, 56)), ...cabeza(tipo, nombreConCuenta(o))];
    if (!acc && lineaValor(o)) partes.push(parrafo(lineaValor(o)));
    const filas = lineasDetalle(o, tx);
    if (acc && o.descripcion) partes.push(parrafo(filas.shift()!.texto));
    const riesgo = acc && o.riesgo && o.consecuencia ? filas.pop() : null;
    if (filas.length) partes.push(datos(filas.map((f) => [f.etiqueta, f.texto])));
    if (riesgo) {
      const resumen = el("summary", { textContent: o.riesgo, title: riesgo.etiqueta });
      partes.push(el("details", {}, resumen, parrafo(o.consecuencia!)));
    }
    if (cogido === o.id) {
      ficha.replaceChildren(...partes, botonera(control(tx("Cancel move", "Cancelar movimiento"), { alPulsar: () => dejar() })));
      return;
    }
    const bm = control(tx("Move", "Mover"), { alPulsar: () => levantar(o) }); bm.classList.add("mover");
    bm.setAttribute("aria-label", tx(`Move ${o.nombre} to another slot`, `Mover ${o.nombre} a otro hueco`));
    if (acc) {
      const pide = soltar.pendiente?.id === o.id;
      if (pide) {
        const si = control(tx("Yes, drop", "Sí, soltar"), { tipo: "destructivo" }), no = control(tx("Cancel", "Cancelar"));
        si.classList.add("soltar-si"); no.classList.add("soltar-no");
        si.setAttribute("aria-label", tx(`Yes, drop ${o.nombre}`, `Sí, soltar ${o.nombre}`)); no.setAttribute("aria-label", tx(`Cancel: keep ${o.nombre}`, `Cancelar: conservar ${o.nombre}`));
        si.addEventListener("click", () => { soltar.confirmar(); raiz.classList.remove("lb-leyendo"); botonDe(foco.zona, foco.i)?.focus(); });
        no.addEventListener("click", () => { soltar.cancelar(); ficha.querySelector<HTMLElement>(".soltar")?.focus(); });
        const g = botonera(no, si); g.dataset.escPropio = "1"; g.setAttribute("role", "group"); g.setAttribute("aria-label", preguntaSoltar(o));
        ficha.replaceChildren(...partes.slice(0, 3), parrafo(preguntaSoltar(o)), g); return;
      }
      const b = control(acc, { tipo: "primario", alPulsar: () => { const res = o.portado ? c.desequipar(o.id) : c.equipar(o.id); if (!res.ok) anunciar(res.why); } });
      b.setAttribute("aria-label", `${acc} ${o.nombre}`);
      const bs = control(tx("Drop", "Soltar"), { alPulsar: () => { if (soltar.pedir(o) === "pregunta") ficha.querySelector<HTMLElement>(".soltar-no")?.focus(); } });
      bs.classList.add("soltar"); bs.setAttribute("aria-label", tx(`Drop ${o.nombre}`, `Soltar ${o.nombre}`));
      partes.push(botonera(b, bm, bs));
      const bb = control(tx("Put on the bar", "Poner en la barra"), { icono: "hand-pointing" }); bb.classList.add("en-barra"); bb.setAttribute("aria-expanded", String(enBarra === o.id));
      bb.setAttribute("aria-label", tx(`Put ${o.nombre} on the action bar: then choose a slot number`, `Poner ${o.nombre} en la barra de acciones: luego elige un número de hueco`));
      bb.addEventListener("click", () => { enBarra = enBarra === o.id ? null : o.id; tarjeta(); ficha.querySelector<HTMLElement>(enBarra ? ".en-barra-hueco" : ".en-barra")?.focus({ preventScroll: true }); });
      partes.push(bb);
      if (enBarra === o.id) {
        const g = el("div", { className: "en-barra-huecos" }); g.setAttribute("role", "group"); g.setAttribute("aria-label", tx("Action bar slot", "Hueco de la barra de acciones"));
        void barraCarga.get().then((m) => {
          if (enBarra !== o.id || !g.isConnected) return;
          const { filas, porFila } = m.medidasDeLaBarra();
          for (let f = 0; f < filas; f++) for (let h = 0; h < porFila; h++) {
            const n = m.rotuloDeHueco(f, h), x = control(n); x.classList.add("en-barra-hueco");
            x.setAttribute("aria-label", tx(`Slot ${n}`, `Hueco ${n}`)); x.title = f ? tx(`Second row, slot ${n.slice(1)}`, `Segunda fila, hueco ${n.slice(1)}`) : tx(`Slot ${n}`, `Hueco ${n}`);
            x.addEventListener("click", () => { const r = m.soltarEnHueco(f, h, { tipo: "objeto", id: o.id }); anunciar(r.ok ? tx(`${o.nombre} is on slot ${n} of the bar`, `${o.nombre} está en el hueco ${n} de la barra`) : r.why); if (r.ok) { enBarra = null; tarjeta(); ficha.querySelector<HTMLElement>(".en-barra")?.focus({ preventScroll: true }); } });
            g.append(x);
          }
          g.querySelector<HTMLElement>(".en-barra-hueco")?.focus();
        }, () => {
          if (enBarra !== o.id || !g.isConnected) return; // cancelled, or a newer card is waiting for the same download
          enBarra = null; tarjeta(); ficha.querySelector<HTMLElement>(".en-barra")?.focus({ preventScroll: true }); sinBarra();
        });
        partes.push(g);
      }
    } else partes.push(botonera(bm));
    ficha.replaceChildren(...partes);
  };
  const cambiar = (id: Vista) => {
    capsFallo = false; capsBolsa?.cancelar(); soltar.cancelar(true); enBarra = null; cogido = null;
    filtro = id; sel = null; raiz.classList.remove("lb-leyendo"); pag.scrollTop = 0;
    pintar(true); tabs.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  };
  const pintar = (fuerza = false) => {
    if (!panel.abierto) return;
    if (filtro === FILTRO_CAPSULAS && !capsulasPagina.tipos().length) filtro = "todo"; // the box went away (the piece was switched off): back to the whole bag
    const todos = c.lista(), f = JSON.stringify(todos) + String(sel) + filtro + String(cogido) + JSON.stringify([capsulasPagina.tipos(), capsulasPagina.afuera(), capsulasPagina.max()]);
    if (!fuerza && f === firma) return;
    firma = f;
    const p = plano(todos, c.estado.huecos || undefined);
    const vista = filtrar(p.bolsa, filtro === FILTRO_CAPSULAS ? "todo" : filtro); // only the bag is filtered; the equipment row stays visible
    if (sel && !todos.some((o) => o.id === sel)) sel = null;
    if (cogido && !todos.some((o) => o.id === cogido)) cogido = null; // it is gone (dropped, or given away elsewhere): nothing left to put down
    if (soltar.pendiente && !todos.some((o) => o.id === soltar.pendiente!.id)) soltar.cancelar(true); // it is gone already: nothing left to ask about
    const tenia = panel.dialog.contains(document.activeElement) && (document.activeElement as HTMLElement).classList.contains("hueco");
    hueco = [...p.equipo.map((o, i) => ({ zona: "equipo" as Zona, i, o })), ...vista.map((o, i) => ({ zona: "bolsa" as Zona, i, o }))];
    if (!sel) {
      const primero = hueco.find((h) => h.zona === "bolsa" && h.o) ?? hueco.find((h) => h.o);
      if (primero?.o) { sel = primero.o.id; foco = { zona: primero.zona, i: primero.i }; }
      else foco = { zona: "bolsa", i: 0 };
    }
    equipoEl.replaceChildren(...p.equipo.map((o, i) => casilla("equipo", i, o)));
    rejilla.replaceChildren(...vista.map((o, i) => casilla("bolsa", i, o)));
    rejilla.setAttribute("aria-label", tx(`Backpack: ${p.ocupados} of ${p.huecos} slots used`, `Mochila: ${p.ocupados} de ${p.huecos} huecos ocupados`));
    const enCapsulas = filtro === FILTRO_CAPSULAS;
    titulo.textContent = nombre(); lista.hidden = ficha.hidden = enCapsulas;
    capsFicha.hidden = capsEl.hidden = !enCapsulas;
    const opciones = vistas().map((id) => ({ id, texto: id === FILTRO_CAPSULAS ? tx("Capsules", "Cápsulas") : tituloFiltro(id) }));
    const grupo = pestanas({ rotulo: tx("Backpack filters", "Filtros de la mochila"), opciones, elegida: filtro, alElegir: cambiar });
    opciones.forEach(({ id, texto }, i) => {
      const b = grupo.el.children[i] as HTMLButtonElement;
      b.classList.add("bolsa-tab"); b.dataset.filtro = id; b.tabIndex = id === filtro ? 0 : -1;
      b.title = `${texto} · ${id === FILTRO_CAPSULAS ? capsulasPagina.tipos().length : cuentaFiltro(p.bolsa, id)}`;
      b.setAttribute("aria-label", b.title);
    });
    tabs.replaceChildren(grupo.el);
    const r = c.resumen();
    cuenta.textContent = [tx(`${cuentaTexto(p)} slots`, `${cuentaTexto(p)} huecos`), p.llena && tx("Full", "Mochila llena"), r.prestigio && tx(`${r.prestigio} Prestige`, `${r.prestigio} de Prestigio`)].filter(Boolean).join(" · ");
    pista.classList.toggle("moviendo", !!cogido);
    pista.textContent = cogido ? tx("Choose a slot. Press the original slot or Esc to cancel.", "Elige otro hueco. Pulsa el de origen o Esc para cancelar.")
      : sel ? "" : r.objetos ? tx("No matches. Choose All to see your items.", "No hay objetos de este tipo. Elige Todo para verlos.")
      : tx("Your bag is empty. Go fishing or try an adventure.", "Tu mochila está vacía. Prueba a pescar o empieza una aventura.");
    pista.hidden = !pista.textContent;
    if (enCapsulas) capsPintar(); else tarjeta();
    parpadean = new Set();
    if (tenia) botonDe(foco.zona, foco.i)?.focus({ preventScroll: true });
  };

  // ── choose, move, hover ──
  const elegir = (zona: Zona, i: number) => {
    foco = { zona, i };
    const o = hueco.find((h) => h.zona === zona && h.i === i)?.o ?? null;
    sel = o ? o.id : null;
    if (soltar.pendiente && soltar.pendiente.id !== sel) soltar.cancelar(true); // another object chosen: the question lapses, nothing was sent
    pintar(true);
    botonDe(zona, i)?.focus({ preventScroll: true });
  };
  const columnas = () => Math.max(1, getComputedStyle(rejilla).gridTemplateColumns.split(" ").filter(Boolean).length);
  const objetoEn = (zona: Zona, i: number): Objeto | null => hueco.find((h) => h.zona === zona && h.i === i)?.o ?? null;
  const bolsaVista = (): (Objeto | null)[] => hueco.filter((h) => h.zona === "bolsa").map((h) => h.o);
  /** Send what the person decided; the server has the last word (the page says it aloud when the new list shows it done, or says why not). */
  const ejecutar = (o: Objeto, orden: Orden): boolean => {
    const r = orden.verbo === "equipar" ? c.equipar(o.id) : orden.verbo === "desequipar" ? c.desequipar(o.id) : c.mover(o.id, orden.hueco);
    if (!r.ok) { anunciar(r.why); return false; }
    esperando = { o, orden }; sel = o.id;
    if (orden.verbo === "mover") foco = { zona: "bolsa", i: orden.hueco };
    return true;
  };
  /** Lift an object with the keyboard (Enter on its chosen slot, or the card's «Move»): the arrows now choose where it goes. */
  const levantar = (o: Objeto): void => {
    // A compacted filter hides occupied slots. Choose a destination on the real grid instead.
    filtro = "todo"; enBarra = null; raiz.classList.remove("lb-leyendo"); cogido = o.id; sel = o.id; decirALectores(avisoCogido(o));
    const zona = o.portado ? "equipo" : "bolsa";
    const i = plano(c.lista(), c.estado.huecos || undefined)[zona].findIndex((x) => x?.id === o.id);
    if (i >= 0) foco = { zona, i };
    pintar(true); botonDe(foco.zona, foco.i)?.focus();
  };
  const dejar = (): void => {
    const origen = hueco.find((h) => h.o?.id === cogido); cogido = null;
    if (origen?.o) { foco = { zona: origen.zona, i: origen.i }; anunciar(avisoDejado(origen.o)); }
    pintar(true); botonDe(foco.zona, foco.i)?.focus();
  };
  panel.cuerpo.addEventListener("click", (e) => {
    if (arrastrado) return;
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button.hueco"); if (!b) return;
    const zona = b.dataset.zona as Zona, i = Number(b.dataset.i);
    tip.hidden = true;
    if (cogido) { colocar(zona, i); return; }
    if (objetoEn(zona, i)) { elegir(zona, i); verDetalle(); }
  });
  tabs.addEventListener("keydown", (e) => {
    const fs = vistas(), i = fs.indexOf(filtro), d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault(); cambiar(fs[e.key === "Home" ? 0 : e.key === "End" ? fs.length - 1 : (i + d + fs.length) % fs.length]);
  });
  const colocar = (zona: Zona, i: number) => {
    const q = hueco.find((h) => h.o?.id === cogido)?.o; if (!q) { cogido = null; pintar(true); return; }
    if (q.id === objetoEn(zona, i)?.id) { dejar(); return; }
    const orden = ordenDeSoltar(q, { zona, i }, bolsaVista());
    if (!orden) { anunciar(avisoNoCabe(q)); return; }
    cogido = null; foco = { zona, i }; ejecutar(q, orden); pintar(true); botonDe(zona, i)?.focus();
  };
  // Y2 part 3, the keyboard twin of dragging: Enter on a slot that is already chosen lifts its object; Enter on any slot puts it down there; Escape leaves it
  panel.dialog.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && (cogido || soltar.pendiente)) {
      e.preventDefault(); e.stopPropagation();
      if (cogido) dejar(); else { soltar.cancelar(); ficha.querySelector<HTMLElement>(".soltar")?.focus(); }
      return;
    }
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button.hueco"); if (!b || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const zona = b.dataset.zona as Zona, i = Number(b.dataset.i), o = objetoEn(zona, i);
    if (e.key !== "Enter" || e.repeat) return;
    if (cogido) { e.preventDefault(); colocar(zona, i); }
    else if (o && o.id === sel && !soltar.pendiente && !unaPagina()) { e.preventDefault(); levantar(o); }
  });
  panel.cuerpo.addEventListener("keydown", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button.hueco"); if (!b || e.altKey || e.ctrlKey || e.metaKey) return;
    const a = mover(b.dataset.zona as Zona, Number(b.dataset.i), e.key, columnas(), c.estado.huecos || undefined);
    if (!a) return;
    e.preventDefault();
    const viejo = botonDe(foco.zona, foco.i); if (viejo) viejo.tabIndex = -1;
    foco = a; const nuevo = botonDe(a.zona, a.i); if (nuevo) { nuevo.tabIndex = 0; nuevo.focus({ preventScroll: false }); }
  });
  const mostrarTip = (b: HTMLElement) => {
    const h = hueco.find((x) => x.zona === b.dataset.zona && x.i === Number(b.dataset.i)); if (!h?.o) { tip.hidden = true; return; }
    tip.replaceChildren(el("strong", { textContent: nombreConCuenta(h.o) }), el("span", { textContent: lineaTipo(h.o) })); tip.dataset.r = rarezaDe(h.o); tip.hidden = false;
    const r = b.getBoundingClientRect(), d = panel.dialog.getBoundingClientRect();
    tip.style.left = `${Math.round(Math.max(4, Math.min(d.width - tip.offsetWidth - 4, r.left - d.left + r.width / 2 - tip.offsetWidth / 2)))}px`;
    tip.style.top = `${Math.round(Math.max(4, r.top - d.top - tip.offsetHeight - 6))}px`;
  };
  panel.cuerpo.addEventListener("pointerover", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("button.hueco"); if (b && e.pointerType === "mouse" && !arrastrando) mostrarTip(b); else if (!b) tip.hidden = true; });
  panel.cuerpo.addEventListener("pointerleave", () => { tip.hidden = true; });
  panel.dialog.addEventListener("close", () => {
    if (arrastrando) { terminarArrastre(arrastrando); arrastrando = null; }
    enBarra = null; soltadaEnBarra++; capsBolsa?.cancelar(); tip.hidden = true; soltar.cancelar(true); cogido = null; esperando = null;
  });
  panel.dialog.addEventListener("cancel", (e) => { if (cogido) { e.preventDefault(); dejar(); return; } if (soltar.pendiente) { e.preventDefault(); soltar.cancelar(); botonDe(foco.zona, foco.i)?.focus({ preventScroll: true }); } }); // Esc answers «Cancelar» first, then closes the panel

  // ── drag and drop: any object to any slot (the server decides); mouse at once, touch after a short hold so the panel still scrolls ──
  const RETENCION_TACTIL_MS = 300, UMBRAL_PX = 8;
  type Arrastre = { o: Objeto; fantasma: HTMLElement; x0: number; y0: number; origen: HTMLElement; vivo: boolean; t0: number; tactil: boolean; temporizador: ReturnType<typeof setTimeout> | null };
  let arrastrando: Arrastre | null = null;
  /** A finger has "held" when its own event times say so (a busy page may run a timer late, never an event out of order). */
  const retenido = (a: Arrastre, t: number): boolean => !a.tactil || t - a.t0 >= RETENCION_TACTIL_MS;
  const destinoEn = (x: number, y: number): Destino | null => {
    const e = document.elementFromPoint(x, y); if (!e) return null;
    const b = e.closest<HTMLElement>("button.hueco");
    if (b) return { zona: b.dataset.zona as Zona, i: Number(b.dataset.i) };
    const z = e.closest<HTMLElement>("[data-zona]")?.dataset.zona; // the gap between slots: the zone, no slot in particular
    return z ? { zona: z as Zona, i: null } : null;
  };
  const limpiarDestinos = (): void => { equipoEl.classList.remove("destino"); rejilla.classList.remove("destino"); for (const x of document.querySelectorAll(".destino-hueco")) x.classList.remove("destino-hueco"); };
  /** BAR1: the slot of the action bar under the pointer, when the dragged thing may live there (a weapon or a relic). */
  const huecoDeBarraEn = (x: number, y: number): { fila: number; hueco: number; el: HTMLElement } | null => {
    const b = document.elementFromPoint(x, y)?.closest<HTMLElement>("#barra-huecos .bh"); if (!b) return null;
    return { fila: Number(b.dataset.fila), hueco: Number(b.dataset.hueco), el: b };
  };
  const terminarArrastre = (a: Arrastre): void => { if (a.temporizador) clearTimeout(a.temporizador); a.fantasma.remove(); a.origen.classList.remove("arrastrando", "levantado"); limpiarDestinos(); };
  panel.cuerpo.addEventListener("pointerdown", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button.hueco[data-arrastrable]"); if (!b || (e.pointerType === "mouse" && e.button !== 0)) return;
    const o = hueco.find((h) => h.o?.id === b.dataset.id)?.o; if (!o) return;
    const tactil = e.pointerType !== "mouse";
    const a: Arrastre = { o, fantasma: el("div", { className: "bolsa-fantasma" }), x0: e.clientX, y0: e.clientY, origen: b, vivo: false, t0: e.timeStamp, tactil, temporizador: null };
    arrastrando = a;
    a.fantasma.dataset.r = rarezaDe(o); a.fantasma.append(imagen(o, 36));
    if (tactil) a.temporizador = setTimeout(() => { a.temporizador = null; if (arrastrando === a) { a.origen.classList.add("levantado"); try { navigator.vibrate?.(12); } catch { /* not everywhere */ } } }, RETENCION_TACTIL_MS);
    try { b.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
  });
  panel.cuerpo.addEventListener("pointermove", (e) => {
    const a = arrastrando; if (!a) return;
    const lejos = Math.hypot(e.clientX - a.x0, e.clientY - a.y0);
    if (!a.vivo) {
      if (lejos < UMBRAL_PX) return;
      if (!retenido(a, e.timeStamp)) { terminarArrastre(a); arrastrando = null; return; } // a finger that moved before the hold is scrolling the panel
      a.vivo = true; tip.hidden = true;
      if (filtro !== "todo") {
        // Keep capture on the stable root when replacing the compacted slots with their actual positions.
        try { panel.cuerpo.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
        filtro = "todo"; sel = a.o.id; pintar(true);
        a.origen = izq.querySelector<HTMLElement>(".hueco.sel") ?? a.origen;
      }
      a.origen.classList.add("arrastrando"); document.body.appendChild(a.fantasma);
    }
    a.fantasma.style.left = `${e.clientX}px`; a.fantasma.style.top = `${e.clientY}px`;
    const d = destinoEn(e.clientX, e.clientY), orden = ordenDeSoltar(a.o, d, bolsaVista());
    limpiarDestinos();
    const hb = a.o.tipo === "arma" || a.o.tipo === "reliquia" ? huecoDeBarraEn(e.clientX, e.clientY) : null; if (hb) hb.el.classList.add("destino-hueco");
    equipoEl.classList.toggle("destino", orden?.verbo === "equipar"); rejilla.classList.toggle("destino", orden?.verbo === "desequipar");
    if (orden && d && d.i !== null) botonDe(d.zona, d.i)?.classList.add("destino-hueco");
  });
  // a finger held on an object is lifting it: the panel must not scroll under it (a touchmove is cancelable until the page starts to scroll)
  panel.cuerpo.addEventListener("touchmove", (e) => { if (arrastrando && retenido(arrastrando, e.timeStamp) && e.cancelable) e.preventDefault(); }, { passive: false });
  panel.cuerpo.addEventListener("contextmenu", (e) => { if (arrastrando && (e.target as HTMLElement).closest("button.hueco")) e.preventDefault(); }); // the long press of a phone
  const soltarDrag = (e: PointerEvent, cancelado: boolean) => {
    const a = arrastrando; arrastrando = null; if (!a) return;
    terminarArrastre(a);
    if (!a.vivo) return;
    arrastrado = true; setTimeout(() => { arrastrado = false; }, 0); // the click that follows a drag is not a choice
    if (cancelado) return;
    const hb = a.o.tipo === "arma" || a.o.tipo === "reliquia" ? huecoDeBarraEn(e.clientX, e.clientY) : null; // BAR1: dropped on a slot of the action bar
    if (hb) { const vez = ++soltadaEnBarra; void barraCarga.get().then((m) => { if (vez !== soltadaEnBarra) return; const r = m.soltarEnHueco(hb.fila, hb.hueco, { tipo: "objeto", id: a.o.id }); anunciar(r.ok ? tx(`${a.o.nombre} is on slot ${m.rotuloDeHueco(hb.fila, hb.hueco)} of the bar`, `${a.o.nombre} está en el hueco ${m.rotuloDeHueco(hb.fila, hb.hueco)} de la barra`) : r.why); }, () => { if (vez === soltadaEnBarra) sinBarra(); }); return; }
    const d = destinoEn(e.clientX, e.clientY), orden = ordenDeSoltar(a.o, d, bolsaVista());
    if (orden) { ejecutar(a.o, orden); pintar(true); }
    else if (d && !(d.zona === "bolsa" && d.i !== null && objetoEn("bolsa", d.i)?.id === a.o.id) && !(a.o.portado && d.zona === "equipo")) anunciar(avisoNoCabe(a.o));
  };
  panel.cuerpo.addEventListener("pointerup", (e) => soltarDrag(e, false));
  panel.cuerpo.addEventListener("pointercancel", (e) => soltarDrag(e, true));

  c.alCambiar(() => {
    if (esperando) { // Y2 part 3: the answer to what was sent: done (said aloud) or refused (the refusal is said below)
      const hecho = cumplida(esperando.orden, c.lista().find((x) => x.id === esperando!.o.id));
      if (hecho) anunciar(avisoHecho(esperando.o, esperando.orden));
      if (hecho || c.estado.ultimoRechazo) esperando = null;
    }
    const nuevos = novedades(antes, c.lista());
    if (panel.abierto) parpadean = nuevos; // the slot of what just arrived flashes (not when the panel only opens)
    pintar();
    if (c.estado.ultimoRechazo) { anunciar(c.estado.ultimoRechazo); c.estado.ultimoRechazo = ""; }
  });
  novedades(antes, c.lista());
  alCambiarIdioma(() => {
    volver.lastElementChild!.textContent = tx("Back to the list", "Volver a la lista");
    if (panel.abierto) { pintar(true); pintarMano(); }
  });
  return { abrir: () => panel.abrir(), cerrar: () => panel.cerrar(), pintar };
}
