// The card of the selected object (on the right; a sheet on touch screens): its DOM and how it is redrawn. Its
// words and rules are in ficha-objeto.ts.
import { tx, ligar, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import { icono } from "./iconos.ts";
import { datosFicha, enlaceDeObjeto, ETIQUETAS_FICHA, fichaVisible, logicaDeObjeto } from "./ficha-objeto.ts";
import { alTocarlo } from "./cajones.ts";
import { esEntrada } from "./constructor-puro.ts";
import type { ExtraConstructor } from "./constructor.ts";
import type { Builder, Herr, Par, Res } from "./constructor-tipos.ts";
import { el } from "./dom.ts";

const T = (en: string, es: string): Par => [en, es]; // a bilingual pair [English, Español]

export type CtxFicha = {
  c: Builder; extra: ExtraConstructor | undefined; abierto(): boolean; decir(t: string): void;
  /** The builder's status line: a card coming up clears its «Nothing selected». */
  estado: HTMLElement;
  viva(f: () => void): void; boton2(texto: Par, titulo: Par, fn: () => Res | void, iconoNombre?: string): HTMLButtonElement;
  aplicarCampo(i: HTMLInputElement): void; elegirModo(m: Herr): Res | void; duplicar(): Res; borrarSeleccion(): Res;
};

/** `tc` = the card's number fields (the builder keeps them in step with a drag); `ranura` = the slot other pieces fill. */
export function montarFicha(ctx: CtxFicha) {
  const { c, extra, abierto, decir, estado, viva, boton2, aplicarCampo, elegirModo, duplicar, borrarSeleccion } = ctx;
  // ---- the object card (C3; ux2-dock: the maqueta's card on the right): the basics of what is selected — its name, the
  // three handles with their real keys, position, turn, size, what touching it does, Duplicar and Borrar (+ anchor, link,
  // back). Every other field is the Inspector drawer's. It shows only for someone who may build here AND with the builder
  // open (fichaVisible); the server still decides every action. Refreshed on events, never per frame. ----
  const ficha = el("aside", { id: "ficha-objeto" });
  ligar(ficha, "aria-label", "Selected object card", "Tarjeta del objeto seleccionado");
  // icon-only button: title + aria-label + data-tip (the tip also shows on keyboard focus); a short label for touch screens
  const bIcono = (ic: string, titulo: Par, corta: () => string, fn: () => Res | void, clase = "") => {
    const b = boton2(["", ""], titulo, fn);
    b.innerHTML = `${icono(ic, 18)}<span class="et" aria-hidden="true">${corta()}</span>`; b.className = `ic ${clase}`.trim();
    viva(() => { const t = tx(titulo[0], titulo[1]); b.setAttribute("aria-label", t); b.dataset.tip = t; const et = b.querySelector(".et"); if (et) et.textContent = corta(); });
    return b;
  };
  const fIcono = el("span", { className: "ico" }); fIcono.innerHTML = icono("package", 20);
  const fTitulo = el("h3");
  const bCerrar = bIcono("x", T("Close the card", "Cerrar la tarjeta"), () => ETIQUETAS_FICHA.cerrar, () => { c.seleccionar(""); }, "cerrar");
  const fSel = el("span", { textContent: tx("Selected", "Seleccionado") });
  const herrTarjeta = ([["mover", "G", ["move", "mover"], ["Move (2 or G)", "Mover (2 o G)"]], ["girar", "R", ["rotate", "girar"], ["Rotate (3 or R)", "Girar (3 o R)"]], ["escalar", "4", ["scale", "escala"], ["Scale (4)", "Escalar (4)"]]] as const).map(([m, k, t, tit]) => {
    const b = boton2(["", ""], tit, () => elegirModo(m));
    b.className = "chip"; b.dataset.modo = m;
    viva(() => { const tt = tx(tit[0], tit[1]); b.setAttribute("aria-label", tt); b.dataset.tip = tt; b.innerHTML = `<kbd>${k}</kbd> ${tx(t[0], t[1])}`; }); // fixed literals (never user input)
    return b;
  });
  const sub = el("p", { className: "sub" }, fSel, ...herrTarjeta.flatMap((b) => [" · ", b]));
  const campoT = (k: string, paso: string, etiqueta: Par) => { const i = el("input", { type: "number", step: paso }); i.dataset.k = k; ligar(i, "aria-label", etiqueta[0], etiqueta[1]); i.addEventListener("change", () => aplicarCampo(i)); return i; };
  const tc = { x: campoT("x", "0.1", T("Position x", "Posición x")), y: campoT("y", "0.1", T("Position y", "Posición y")), z: campoT("z", "0.1", T("Position z", "Posición z")), ry: campoT("ry", "1", T("Rotation in degrees", "Giro en grados")), u: campoT("u", "0.1", T("Size", "Tamaño")) };
  ligar(tc.u, "placeholder", "varies", "varía"); tc.u.min = "0.05";
  const fAlTocar = el("span", { className: "campo texto" });
  const rAlTocar = [ligar(el("dt"), "textContent", "On touch", "Al tocarlo"), el("dd", {}, fAlTocar)];
  const kv = el("dl", { className: "kv" },
    ligar(el("dt"), "textContent", "Position", "Posición"), el("dd", { className: "tres" }, tc.x, tc.y, tc.z),
    ligar(el("dt"), "textContent", "Rotation", "Giro"), el("dd", { className: "unidad" }, tc.ry, el("span", { textContent: "°" })),
    ligar(el("dt"), "textContent", "Size", "Tamaño"), el("dd", {}, tc.u), ...rAlTocar);
  const ranura = extra?.ranura ?? el("div", { className: "ranura" }); // huecos.ts puts «Hacer hueco / Poner obra / Vaciar» here for a picture
  const bDuplicar = boton2(T("Duplicate", "Duplicar"), T("Make a copy and grab it (Shift+D or Ctrl+D)", "Hacer una copia y cogerla (Mayús+D o Ctrl+D)"), () => duplicar(), "copy");
  const bBorrar = boton2(T("Delete", "Borrar"), T("Remove it from the world; with several chosen, deletes them together (Del; Ctrl+Z brings it back)", "Quitarlo del mundo; con varios elegidos, los borra juntos (Supr; Ctrl+Z lo devuelve)"), () => borrarSeleccion(), "trash");
  bBorrar.classList.add("peligro");
  const bFijar = bIcono("push-pin", ["Pin (P)", "Anclar (P)"], () => ETIQUETAS_FICHA.anclar, () => c.fijar());
  const bCopiarEnlace = bIcono("link", T("Copy link to this place", "Copiar enlace a este sitio"), () => ETIQUETAS_FICHA.enlace, () => copiarEnlace());
  const bVolver = bIcono("arrow-u-up-left", ["Back to where you were", "Volver a donde estabas"], () => ETIQUETAS_FICHA.volver, () => (extra?.volver?.() ? { ok: true } : { ok: false, why: tx("there is nowhere to go back to", "no hay a dónde volver") })); // i18n-ok: [English, Spanish] pair
  const acciones = el("div", { className: "acciones" }, bDuplicar, bBorrar, el("span", { className: "hueco-flex" }), bFijar, bCopiarEnlace, bVolver);
  acciones.setAttribute("role", "toolbar"); ligar(acciones, "aria-label", "Actions of the selected object", "Acciones del objeto seleccionado");
  ficha.append(el("div", { className: "cab" }, fIcono, fTitulo, bCerrar), sub, el("div", { className: "cuerpo" }, kv, ranura), acciones);
  ficha.addEventListener("keydown", (e) => { // typing in the card stays in the card; Esc leaves it like the builder's Esc
    if (!esEntrada(e.target)) return;
    e.stopPropagation();
    if (e.key === "Escape") { (e.target as HTMLElement).blur(); c.seleccionar(""); decir(tx("Nothing selected.", "Nada seleccionado.")); }
  });
  ficha.hidden = true;
  document.body.append(ficha);
  ficha.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch, not a click on the world
  function copiarEnlace(): Res {
    const o = c.objeto(c.estado.seleccionado), url = o ? enlaceDeObjeto(location, o) : null;
    if (!url) return { ok: false, why: tx("select something first (click)", "selecciona algo antes (clic)") };
    navigator.clipboard?.writeText(url).then(() => decir(tx("Link copied.", "Enlace copiado.")), () => decir(tx(`Copy the link: ${url}`, `Copia el enlace: ${url}`)));
    if (!navigator.clipboard) decir(tx(`Copy the link: ${url}`, `Copia el enlace: ${url}`));
    return { ok: true };
  }
  let firmaFicha = "";
  function pintarFicha(): void {
    const o = c.estado.seleccionado ? c.objeto(c.estado.seleccionado) : null;
    const ver = fichaVisible(c.estado.puede, abierto(), o ? o.id : "");
    document.documentElement.classList.toggle("ficha-hoja", ver); // touch CSS: the card is a sheet over the dock (toggle with a force writes nothing when the class already is so)
    if (!ver) { if (!ficha.hidden) ficha.hidden = true; firmaFicha = ""; return; }
    const volver = !!extra?.puedeVolver?.();
    const toca = alTocarlo(o!, extra?.mundo ? logicaDeObjeto(o!, extra.mundo()).salen : []);
    const n = c.estado.seleccionados.length;
    const firma = JSON.stringify([o!.id, c.estado.modo, o!.fijado, o!.nombre, o!.tipo, volver, toca, n, idiomaActivo()]);
    if (firma === firmaFicha && !ficha.hidden) return; // nothing changed: no DOM work (the numbers follow mostrarDonde)
    firmaFicha = firma;
    const d = datosFicha(o!);
    fTitulo.textContent = d.titulo; fIcono.setAttribute("data-tip", d.tipo); fIcono.setAttribute("aria-label", d.tipo); fIcono.setAttribute("role", "img");
    if (estado.textContent === tx("Nothing selected.", "Nada seleccionado.")) decir(""); // a card is up: the line from the last empty click is no longer true
    fSel.textContent = n > 1 ? tx(`${n} selected`, `${n} seleccionados`) : tx("Selected", "Seleccionado");
    for (const b of herrTarjeta) b.setAttribute("aria-pressed", String(b.dataset.modo === c.estado.modo));
    fAlTocar.textContent = toca; for (const e of rAlTocar) e.hidden = !toca;
    const fij = o!.fijado === true, t = fij ? tx("Release (P)", "Soltar (P)") : tx("Pin (P)", "Anclar (P)");
    bFijar.innerHTML = `${icono(fij ? "push-pin-slash" : "push-pin", 18)}<span class="et" aria-hidden="true">${fij ? ETIQUETAS_FICHA.soltar : ETIQUETAS_FICHA.anclar}</span>`;
    bFijar.dataset.tip = t; bFijar.setAttribute("aria-label", t); bFijar.setAttribute("aria-pressed", String(fij));
    bVolver.hidden = !volver;
    ficha.hidden = false;
  }

  const olvidarFicha = (): void => { firmaFicha = ""; }; // the next pintarFicha redraws
  return { tc, ranura, pintarFicha, olvidarFicha };
}
