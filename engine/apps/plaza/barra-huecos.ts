// barra-huecos: the action bar of numbered slots (bottom centre), and the ONE function everything that puts something on it calls.
// Ten slots per row (five on a phone), numbered 1…0, a toggle for a second row. A slot holds an ACTION (an id a feature registered: «bailar»,
// «impulso»…) or a Bag OBJECT (a weapon or a relic: its key puts it on / takes it off, the same «Carry» / «Put away» the Bag has — the jetpack
// goes on the back that way). The layout is the person's, kept ON THE SERVER (features/inventario, v8): the page draws what the server says
// and asks; with nothing saved it draws today's instant actions as the default, and saves them with the first change.
// Shared contract (BAR1 / LIB1 / Bag): a drag carries the mime MIME_ACCION with {"tipo":"accion"|"objeto","id":…}; a pointer or a button ends
// in soltarEnHueco(fila, hueco, carga). Only this file writes the bar; the Bag and the Book only call it. Every drag has a non-drag way: the
// Bag's card says «Put on the bar» + a slot number, the slot's own key does it, Delete empties a focused slot, and an agent sends the intent `hueco`.
import type { Action } from "../../packages/feature/src/index.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { cambiar, cargaDe, entradaDe, FILAS, HUECOS_POR_FILA, indice, numeroDe, poner } from "../../features/inventario/barra.ts";
import type { Barra, CargaBarra } from "../../features/inventario/barra.ts";
import type { inventarioCtl } from "../../features/inventario/client.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts";
import { accesos, ICONO_DE_ACCESO, ORDEN_INICIAL } from "./barra-accesos.ts";
import { accesosIndice, ICONO_DE_INDICE } from "./indice-juego.ts";
import { montarCintas } from "./barra-cintas-ui.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { accionesDeLaBarra } from "./acciones-barra.ts";
import { ICONO_TIPO } from "./bolsa-rejilla.ts";
import { fotoDeClase, nombreClaro, tituloDeHueco } from "./barra-foto.ts";
import { esIdDeHabilidad } from "../../features/lucha/habilidades.ts";
import { escribiendo } from "./escribiendo.ts";
import { icono } from "./iconos.ts";
import { ic } from "./piezas.ts";
import { ICONO_DE_ACCION, ICONO_POR_DEFECTO } from "./libro-acciones-datos.ts";
import { anunciar } from "./paneles.ts";
import { MUNDO, teclado } from "./teclado.ts";
import { montarTip } from "./tip.ts";
import type { Teclas } from "./teclas.ts";

export const MIME_ACCION = "application/x-numinia-accion";
const MIME_HUECO = "application/x-numinia-hueco"; // a slot dragged onto another slot (they swap)
export type Carga = CargaBarra;
export type Res = { ok: true } | { ok: false; why: string };
type Inv = typeof inventarioCtl;
type Montada = { acts: readonly Action[]; inv: Inv; porFila: () => number; vista: () => Barra };
let activa: Montada | null = null;
const no = (why: string): Res => ({ ok: false, why });

/** What a drag (HTML5) carries, or null when it is not ours. Pure on the data given. */
export function cargaDeArrastre(dt: Pick<DataTransfer, "getData"> | null): Carga | null {
  let t = ""; try { t = dt?.getData(MIME_ACCION) ?? ""; } catch { return null; }
  if (!t) return null;
  try {
    const o = JSON.parse(t) as { tipo?: unknown; id?: unknown };
    return (o.tipo === "accion" || o.tipo === "objeto") && typeof o.id === "string" && o.id.length > 0 && o.id.length <= 20 ? { tipo: o.tipo, id: o.id } : null;
  } catch { return null; }
}
/** The text a drag must carry for `carga` (what the Bag and the Book put in `dataTransfer.setData(MIME_ACCION, …)`). */
export const textoDeArrastre = (carga: Carga): string => JSON.stringify({ tipo: carga.tipo, id: carga.id });

/** How many rows and slots per row the bar draws now (the Bag's «Put on the bar» offers exactly these). */
export const medidasDeLaBarra = (): { filas: number; porFila: number } => ({ filas: FILAS, porFila: activa ? activa.porFila() : HUECOS_POR_FILA });

/** Put an action or a Bag object in slot `hueco` (0-based: key 1 is 0) of row `fila` (0 or 1). The server keeps it and has the last word; the same thing is in one slot only (it moves). */
export function soltarEnHueco(fila: number, hueco: number, carga: Carga): Res {
  const m = activa; if (!m) return no(tx("the action bar is not on this page", "la barra de acciones no está en esta página"));
  if (indice(fila, hueco) === null) return no(tx("that slot does not exist: the bar has 2 rows of 10 slots", "ese hueco no existe: la barra tiene 2 filas de 10 huecos"));
  if (carga.tipo === "accion") { if (!m.acts.some((a) => a.id === carga.id)) return no(tx("that action is not in this world", "esa acción no está en este mundo")); }
  else if (carga.tipo === "objeto") { const o = m.inv.lista().find((x) => x.id === carga.id); if (!o) return no(tx("you do not have that", "no tienes eso")); if (o.tipo !== "arma" && o.tipo !== "reliquia") return no(tx("only a weapon or a relic can go on the bar", "solo un arma o una reliquia puede ir en la barra")); }
  else return no(tx("Choose an action or an item from your bag.", "Elige una acción o un objeto de la mochila."));
  const b = poner(m.vista(), fila, hueco, carga);
  return b ? m.inv.guardarBarra(b) : no(tx("that does not fit the bar", "eso no cabe en la barra"));
}
/** Empty a slot. */
export function vaciarHueco(fila: number, hueco: number): Res {
  const m = activa; if (!m) return no(tx("the action bar is not on this page", "la barra de acciones no está en esta página"));
  const b = poner(m.vista(), fila, hueco, null);
  return b ? m.inv.guardarBarra(b) : no(tx("that slot does not exist", "ese hueco no existe"));
}
/** Without a keymap this is the slot position. Its keycap follows the current binding instead. */
export const rotuloDeHueco = (fila: number, hueco: number, teclas?: Pick<Teclas, "etiqueta">): string =>
  (fila ? "⇧" : "") + (teclas ? teclas.etiqueta(`barra${numeroDe(hueco)}`) : numeroDe(hueco));

/** The default for a person who never touched the bar: today's instant actions in order (the jetpack is placed by hand; the gestures have their wheel on a phone). Pure. */
export function porDefecto(acts: readonly Action[], porFila: number, movil: boolean): string[] {
  const ids: string[] = [];
  // a world with fighting: the kit's three abilities take slots 1–3 (their keys are the slots' keys; the Book's «Spells» page puts them elsewhere)
  for (const a of acts) if (esIdDeHabilidad(a.id) && a.disponible?.() === true && !ids.includes(a.id)) ids.push(a.id);
  for (const a of movil ? acts : accionesDeLaBarra(acts)) if (a.feature !== "jetpack" && !esIdDeHabilidad(a.id) && !(movil && a.feature === "gestos") && !(!movil && a.key === "KeyE") && !ids.includes(a.id)) ids.push(a.id); // «Frases» has its top-bar button on a desktop; a phone draws no top bar, so it keeps its slot. On a desktop an action that already answers E (reel in the line) needs no slot of its own; a phone has no E, so it keeps one
  const huecos = Array.from({ length: FILAS * HUECOS_POR_FILA }, () => "");
  ids.slice(0, FILAS * porFila).forEach((id, k) => { huecos[Math.floor(k / porFila) * HUECOS_POR_FILA + (k % porFila)] = entradaDe({ tipo: "accion", id }); });
  return huecos;
}

/** A desktop bar nobody has touched: the ten accesses in the first row, today's instant actions (a fighting world's abilities first) in the second. A phone keeps `porDefecto`. Pure. */
export function inicial(acts: readonly Action[], porFila: number, movil: boolean): string[] {
  const antes = porDefecto(acts, porFila, movil);
  if (movil) return antes;
  const primera = ORDEN_INICIAL.map((id) => entradaDe({ tipo: "accion", id }));
  const resto = antes.filter((e) => e !== "" && !primera.includes(e)).slice(0, HUECOS_POR_FILA);
  return [...primera, ...resto, ...Array.from({ length: HUECOS_POR_FILA - resto.length }, () => "")];
}

export type Opciones = {
  raiz: HTMLElement; acts: readonly Action[]; inv: Inv; teclas: Teclas; movil: boolean;
  /** false while another thing owns the digits (building, the gestures wheel, a conversation, a photo…) */
  libre: () => boolean;
  /** the world took this action off the screen */
  oculta: (a: Action) => boolean;
  /** shades a button while its action recharges (main.ts passes accion-enfria.ts's: one copy in the start bundle, not a second chunk) */
  enfria: (el: HTMLElement, ms: number, rotulo: string, texto: (s: string) => string) => void;
};

export function montarBarra(o: Opciones) {
  const propias: readonly Action[] = [...o.acts, ...accesos()];
  // the rest of the book's index, to be put by hand: never in the default bar, never over an action that already has that id
  const acts: readonly Action[] = [...propias, ...accesosIndice().filter((a) => !propias.some((p) => p.id === a.id))];
  const porFila = (): number => (o.movil ? 5 : HUECOS_POR_FILA);
  const vista = (): Barra => { const g = o.inv.barra(); if (g.guardada) return { huecos: g.huecos, segunda: g.segunda };
    const huecos = inicial(o.acts, porFila(), o.movil); // an untouched desktop bar shows the second row when a kit ability landed there
    return { huecos, segunda: g.segunda || (!o.movil && huecos.slice(HUECOS_POR_FILA).some((e) => { const c = cargaDe(e); return !!c && esIdDeHabilidad(c.id); })) };
  };
  activa = { acts, inv: o.inv, porFila, vista };
  const raiz = o.raiz; raiz.classList.add("barra-huecos"); raiz.setAttribute("role", "group"); raiz.dataset.huecos = String(porFila());
  const botones: HTMLButtonElement[] = [], filas: HTMLElement[] = [];
  const ids = new Map<string, Action[]>(); for (const a of acts) ids.set(a.id, [...(ids.get(a.id) ?? []), a]);
  for (let f = 0; f < FILAS; f++) {
    const fila = document.createElement("div"); fila.className = "bh-fila"; fila.dataset.fila = String(f); filas.push(fila);
    for (let h = 0; h < HUECOS_POR_FILA; h++) {
      const b = document.createElement("button"); b.type = "button"; b.className = "bh"; b.dataset.fila = String(f); b.dataset.hueco = String(h); b.draggable = true; b.hidden = h >= porFila();
      b.dataset.barraFila = String(f); b.dataset.barraHueco = String(h); // data-barra-fila / data-barra-hueco: the marks the Book's finger drop reads off the element under the finger (libro-acciones-barra.ts ATR_*)
      const k = document.createElement("kbd"); const n = document.createElement("span"); n.className = "bh-n";
      b.append(k, n); fila.append(b); botones.push(b);
    }
  }
  const mas = document.createElement("button"); mas.type = "button"; mas.className = "bh-mas"; mas.append(ic("arrow-up", 24));
  montarTip(); // the slots say what they are in the one tooltip
  const nombrar = (): void => { raiz.setAttribute("aria-label", tx("Action bar", "Barra de acciones")); };
  nombrar(); alCambiarIdioma(nombrar);
  raiz.append(filas[1], filas[0], mas);
  raiz.addEventListener("keydown", (ev) => { if (teclaDeBoton(ev)) ev.stopPropagation(); });
  const botonDe = (f: number, h: number): HTMLButtonElement => botones[f * HUECOS_POR_FILA + h];
  const aire = (a: Action): boolean => !o.oculta(a) && (a.disponible ? a.disponible() : true);
  const iconoDe = (id: string): string => ICONO_DE_ACCESO[id] ?? ICONO_DE_INDICE[id] ?? ICONO_DE_ACCION[id] ?? ICONO_POR_DEFECTO;
  const nombreDe = (e: string): { texto: string; icono: string; accion?: Action[]; objeto?: ReturnType<Inv["lista"]>[number] } => {
    const c = cargaDe(e); if (!c) return { texto: "", icono: "" };
    if (c.tipo === "accion") { const as = ids.get(c.id); return as ? { texto: as[0].label, icono: iconoDe(c.id), accion: as } : { texto: "", icono: "" }; }
    const ob = o.inv.lista().find((x) => x.id === c.id); return ob ? { texto: ob.nombre, icono: ob.icono || ICONO_TIPO[ob.tipo], objeto: ob } : { texto: "", icono: "" };
  };
  let firma = "";
  const pintar = (): void => {
    const v = vista(), lista = o.inv.lista();
    const f = JSON.stringify([v, lista.map((x) => [x.id, x.portado, x.nombre, x.clase]), [...ids.values()].map((as) => as.some(aire)), tx("en", "es")]);
    const en = tx("en", "es") === "en";
    if (f === firma) return; firma = f;
    for (let fi = 0; fi < FILAS; fi++) for (let h = 0; h < HUECOS_POR_FILA; h++) {
      const b = botonDe(fi, h), e = v.huecos[fi * HUECOS_POR_FILA + h], d = nombreDe(e), rotulo = rotuloDeHueco(fi, h);
      // A cooldown belongs to the action, not the slot it has just left.
      if (b.dataset.enfria !== undefined && b.dataset.entrada !== e) o.enfria(b, 0, "", (s) => s);
      b.dataset.entrada = e ?? "";
      const libre = !e, apagado = !libre && (!d.texto || !!d.accion && !d.accion.some(aire)), puesto = d.objeto?.portado === true;
      b.classList.toggle("vacio", libre); b.classList.toggle("apagado", apagado); b.classList.toggle("puesto", puesto);
      const binding = `barra${numeroDe(h)}`, key = o.teclas.principal(binding);
      const shortcut = key.replace(/^Ctrl\+/, "Control+").replace(/^(Control\+)?(?:Digit|Key)/, "$1");
      const tecla = rotuloDeHueco(fi, h, o.teclas);
      const k = b.firstElementChild as HTMLElement;
      k.textContent = tecla; // the whole name of a long key is in the slot's own tooltip (hint)
      const hint = tecla === rotulo ? rotulo : `${rotulo} (${tecla})`;
      b.setAttribute("aria-disabled", String(apagado)); b.setAttribute("aria-keyshortcuts", fi ? `Shift+${shortcut}` : shortcut);
      // only a picture on the slot (no words: they did not fit and broke the row); the name stays in the tooltip and in what a reader hears.
      // An object with a drawn picture of its class (barra-foto.ts, our own constant SVG) wears it; otherwise the house icon.
      // Safe: icono() only returns a house SVG from its fixed table, "" for an unknown name, never the action's or the object's text.
      const foto = fotoDeClase(d.objeto?.clase);
      (b.querySelector(".bh-n") as HTMLElement).innerHTML = foto || (d.icono ? icono(d.icono, 22) || icono(ICONO_POR_DEFECTO, 22) : "");
      const nombre = d.accion ? nombreClaro(d.accion[0].id, d.texto, en) : d.texto || tx("Unavailable here", "No disponible aquí");
      const ayuda = libre ? tx(`Slot ${hint}: empty. Drag an action or an item from your bag here.`, `Hueco ${hint}: vacío. Arrastra aquí una acción o un objeto de la mochila.`)
        : apagado ? tx(`${hint} · ${nombre}. Not possible now.`, `${hint} · ${nombre}. Ahora no se puede.`)
        : d.accion ? tituloDeHueco(hint, nombre, d.accion[0].describe) : tx(`${hint} · ${d.texto}: press to ${puesto ? "take it off" : "put it on"}`, `${hint} · ${d.texto}: pulsa para ${puesto ? "quitártelo" : "ponértelo"}`);
      b.setAttribute("data-tip", ayuda);
      const etiqueta = libre ? tx(`Slot ${rotulo}, empty`, `Hueco ${rotulo}, vacío`) : tx(`Slot ${rotulo}: ${nombre}${puesto ? ", worn" : ""}${apagado ? ", not possible now" : ""}`, `Hueco ${rotulo}: ${nombre}${puesto ? ", puesto" : ""}${apagado ? ", ahora no se puede" : ""}`);
      b.dataset.nombre = etiqueta;
      b.setAttribute("aria-label", b.dataset.enfria !== undefined ? `${etiqueta}. ${tx(`recharging ${b.dataset.enfria} s`, `recargando ${b.dataset.enfria} s`)}` : etiqueta);
    }
    filas[1].hidden = !v.segunda; mas.setAttribute("aria-pressed", String(v.segunda));
    const rotuloMas = (v.segunda ? tx("Hide the second row", "Ocultar la segunda fila") : tx("Show the second row", "Mostrar la segunda fila"))
      + (o.movil ? "" : tx(" (Shift+1…0)", " (Mayús+1…0)"));
    mas.setAttribute("data-tip", rotuloMas); mas.setAttribute("aria-label", rotuloMas);
  };
  /** Use what is in a slot: run the action (every action sharing the id), or put the object on / take it off. */
  const usar = (fila: number, hueco: number): void => {
    const e = vista().huecos[fila * HUECOS_POR_FILA + hueco], d = nombreDe(e);
    if (!d.texto) { if (!e) anunciar(tx(`Slot ${rotuloDeHueco(fila, hueco)} is empty. Choose «Put on the bar» in your bag.`, `El hueco ${rotuloDeHueco(fila, hueco)} está vacío. Elige «Poner en la barra» en la mochila.`)); else anunciar(tx(`Slot ${rotuloDeHueco(fila, hueco)}: what it holds is not available here.`, `Hueco ${rotuloDeHueco(fila, hueco)}: lo que guarda no está disponible aquí.`)); return; }
    if (d.accion) {
      let ran = false;
      for (const a of d.accion) if (aire(a)) { a.run(); ran = true; }
      if (!ran) { const name = nombreClaro(d.accion[0].id, d.texto, tx("en", "es") === "en"); anunciar(tx(`${name}: not possible now.`, `${name}: ahora no se puede.`)); }
      return;
    }
    if (d.objeto) { const r = d.objeto.portado ? o.inv.desequipar(d.objeto.id) : o.inv.equipar(d.objeto.id); if (!r.ok) anunciar(r.why); }
  };
  for (const b of botones) {
    const f = Number(b.dataset.fila), h = Number(b.dataset.hueco);
    // A pointer click lets go first: a panel must not take the slot as its return target, or Enter would reopen it.
    b.addEventListener("click", (e) => { if (e.detail) b.blur(); usar(f, h); });
    b.addEventListener("keydown", (e) => { if ((e.code === "Delete" || e.code === "Backspace") && !e.repeat) { e.preventDefault(); const r = vaciarHueco(f, h); anunciar(r.ok ? tx(`Slot ${rotuloDeHueco(f, h)} emptied`, `Hueco ${rotuloDeHueco(f, h)} vaciado`) : r.why); } });
    b.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
    b.addEventListener("dragstart", (e) => {
      const c = cargaDe(vista().huecos[f * HUECOS_POR_FILA + h]); if (!c || !e.dataTransfer) { e.preventDefault(); return; }
      e.dataTransfer.setData(MIME_ACCION, textoDeArrastre(c)); e.dataTransfer.setData(MIME_HUECO, `${f},${h}`); e.dataTransfer.effectAllowed = "move";
    });
    b.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes(MIME_ACCION)) { e.preventDefault(); b.classList.add("destino-hueco"); } });
    b.addEventListener("dragleave", () => b.classList.remove("destino-hueco"));
    b.addEventListener("drop", (e) => {
      b.classList.remove("destino-hueco");
      const c = cargaDeArrastre(e.dataTransfer); if (!c) return; e.preventDefault();
      const de = (e.dataTransfer?.getData(MIME_HUECO) ?? "").split(",").map(Number);
      const r = de.length === 2 && indice(de[0], de[1]) !== null ? (() => { const x = cambiar(vista(), de[0], de[1], f, h); return x ? o.inv.guardarBarra(x) : no("slot"); })() : soltarEnHueco(f, h, c);
      anunciar(r.ok ? tx(`Slot ${rotuloDeHueco(f, h)} set`, `Hueco ${rotuloDeHueco(f, h)} puesto`) : r.why);
    });
  }
  mas.addEventListener("pointerdown", (e) => e.stopPropagation());
  mas.addEventListener("click", (e) => { const v = vista(); const r = o.inv.guardarBarra({ huecos: v.huecos, segunda: !v.segunda }); if (!r.ok) anunciar(r.why); if (e.detail) mas.blur(); });
  // the keys: 1…0 the first row, Shift+1…0 the second (when shown); never while another thing owns the digits or somebody types
  teclado.escuchar({ id: "barra-huecos", capa: MUNDO, tarde: true, pulsar: (e) => {
    // The keymap checks Ctrl/Meta against the actual binding, including custom chords.
    if (e.defaultPrevented || e.isComposing || e.repeat || e.altKey || escribiendo(e) || !o.libre()) return false;
    for (let n = 0; n < 10; n++) {
      if (!o.teclas.es(e, `barra${(n + 1) % 10}`)) continue;
      if (n >= porFila()) return false;
      const fila = e.shiftKey ? 1 : 0;
      if (fila && !vista().segunda) { // a hidden row runs nothing; say why when there is something in it
        if (vista().huecos[HUECOS_POR_FILA + n]) anunciar(tx("The second row is hidden. Show it with the up arrow on the bar.", "La segunda fila está oculta. Muéstrala con la flecha hacia arriba de la barra."));
        return false;
      }
      e.preventDefault(); usar(fila, n); return true;
    }
    return false;
  } });
  const reescribir = (): void => { firma = ""; pintar(); };
  alCambiarIdioma(reescribir); o.teclas.alCambiar(reescribir); o.inv.alCambiar(pintar); pintar();
  cadaVisible(pintar, 500); // the doors the accesses press appear and hide on their own; `pintar` only writes when something changed
  if (!o.movil) { // «Edit bars» is a desktop tool; a phone keeps its bar as it was
    const cintas = montarCintas({ raiz, fila2: filas[1], catalogo: () => [...ids.values()].map((as) => as[0]), iconoDe, posible: aire, segunda: () => vista().segunda,
      ponerSegunda: (si) => { const r = o.inv.guardarBarra({ huecos: vista().huecos, segunda: si }); if (!r.ok) anunciar(r.why); } });
    o.inv.alCambiar(cintas.pintar);
  }
  return {
    pintar,
    /** The slot buttons that hold an action, for the recharge shading (the dash). */
    botones: (): { a: Action; b: HTMLButtonElement }[] => {
      const v = vista(), out: { a: Action; b: HTMLButtonElement }[] = [];
      v.huecos.forEach((e, i) => { const c = cargaDe(e); if (c?.tipo === "accion") for (const a of ids.get(c.id) ?? []) if (a.restante) out.push({ a, b: botones[i] }); });
      return out;
    },
    enfriar: (): void => { for (const { a, b } of botones.map((b, i) => ({ b, e: vista().huecos[i] })).flatMap(({ b, e }) => { const c = cargaDe(e); return c?.tipo === "accion" ? (ids.get(c.id) ?? []).filter((a) => a.restante).map((a) => ({ a, b })) : []; })) o.enfria(b, a.restante?.() ?? 0, a.label, (s) => tx(`recharging ${s} s`, `recargando ${s} s`)); },
  };
}
export type BarraMontada = ReturnType<typeof montarBarra>;
