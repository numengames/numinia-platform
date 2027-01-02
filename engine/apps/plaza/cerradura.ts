// cerradura (D-042): a code lock's own keypad — real HTML buttons (0-9, borrar, abrir), not a 3D panel, so it works
// without hand tracking, reads with a screen reader and is tapped like any button on a phone. «E: abrir» (or a click)
// on a code lock opens it instead of sending the intent at once (huecos' `local()` trick, U12); a key lock needs
// nothing typed, so it keeps the plain J4 flow (interactuar.ts sends `abrir` straight away). The server still checks
// everything: this file only shows the digits typed and the server's answer.
import { RANGO } from "./capas.ts";
import { crearVentana } from "./ventana-base.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { botonCerrar } from "./cerrar.ts";
import { el } from "./dom.ts";
import { marcoDeId, vestirMarco } from "./marco-casa.ts";
import { boton, botonera, datos, dosPaginas, etiqueta, fila, ic, leer, nota, titulo } from "./piezas.ts";
import { ordenDeTecla, siguienteBoton, ofertasCerradura, type Oferta } from "./cerradura-logica.ts";
export { CERRADURA_ALCANCE_M, type Oferta } from "./cerradura-logica.ts";
type Res = { ok: true } | { ok: false; why: string };
type Cerradura = { id: string; metodo: "codigo" | "llave" | "palabra"; abierta: boolean; nombre: string; x: number; y: number; z: number; clave?: string };
export type OpcionesCerradura = {
  cerradura: {
    cerraduras(): Cerradura[];
    abrir(id: string, codigo?: string): Res;
    estado: { ultimoRechazo: string };
    alCambiar: (f: (que: string) => void) => () => void;
  };
  /** A lock of method `palabra` asks its question through this (apps/plaza/clave.ts `pedir`). */
  pedirClave?: (id: string) => unknown;
};

export function montarCerradura(o: OpcionesCerradura) {
  const c = o.cerradura;
  let abierto: string | null = null, digitos = "";
  let recorriendo = false; // whether Tab moved the focus since the last digit

  const ventana = crearVentana({ id: "cerradura-teclado", modal: true, capa: { id: "cerradura", rango: RANGO.panel + 4 }, cerrar: () => cerrarTeclado() });
  const capa = ventana.el;
  ligar(capa, "aria-label", "Lock keypad", "Teclado de la cerradura");
  const caja = el("div", { className: "ventana-caja ventana-teclado panel-j5" });
  const pantalla = el("output"), aviso = el("div", { className: "ventana-aviso" });
  pantalla.setAttribute("aria-live", "polite"); aviso.setAttribute("role", "status");
  const refrescarPantalla = () => { aviso.textContent = ""; pantalla.textContent = digitos ? "•".repeat(digitos.length) : "—"; };
  const cerrarTeclado = () => { ventana.ocultar(); abierto = null; digitos = ""; refrescarPantalla(); };
  const cerrar = botonCerrar(), atras = el("button", { type: "button", className: "mc-boton" }, ic("arrow-u-up-left", 20));
  ligar(atras, "aria-label", "Back to the world", "Volver al mundo");
  const esc = ligar(el("button", { type: "button", className: "mc-esc" }), "textContent", "Esc · Back", "Esc · Volver");
  for (const b of [cerrar, atras, esc]) b.addEventListener("click", cerrarTeclado);
  const { raiz, izq, pag } = dosPaginas(caja);
  const nombre = titulo("");
  const cifras = [..."1234567890"].map(d => {
    const b = boton(d, { alPulsar: () => { if (digitos.length < 8) { digitos += d; refrescarPantalla(); } } });
    return ligar(b, "aria-label", `Digit ${d}`, `Cifra ${d}`);
  });
  const borrarBtn = ligar(boton("", { alPulsar: () => { digitos = digitos.slice(0, -1); refrescarPantalla(); } }), "textContent", "Delete", "Borrar");
  ligar(borrarBtn, "title", "Delete the last digit", "Borrar la última cifra");
  const abrirBtn = ligar(boton("", { alPulsar: () => {
    if (!abierto) return;
    if (digitos.length < 3) {
      aviso.textContent = tx("Enter 3 to 8 digits.", "El código es de 3 a 8 cifras.");
      aviso.scrollIntoView?.({ block: "nearest" });
      return;
    }
    const r = c.abrir(abierto, digitos);
    if (!r.ok) aviso.textContent = r.why;
  } }), "textContent", "Open", "Abrir");
  const teclado = fila({ nombre: "", actual: true, va: true, alPulsar: () => cifras[0]!.focus() });
  const linea = datos([["", pantalla]]);
  alCambiarIdioma(() => {
    teclado.querySelector(".lb-fila-n")!.textContent = tx("Numeric keypad", "Teclado numérico");
    linea.querySelector("dt")!.textContent = tx("Input", "Entrada");
  });
  izq.append(ligar(etiqueta(""), "textContent", "Interaction", "Interacción"), ligar(titulo(""), "textContent", "Lock", "Cerradura"), teclado);
  leer(raiz);
  pag.append(nombre, ligar(nota(""), "textContent", "Enter 3 to 8 digits. Never use a personal PIN.", "Introduce entre 3 y 8 cifras. No uses tu PIN personal."), linea, botonera(...cifras, borrarBtn, abrirBtn), aviso);
  caja.insertBefore(el("header", {}, atras, ligar(el("h2"), "textContent", "Lock", "Cerradura"), cerrar), raiz);
  caja.append(el("footer", { className: "mc-pie" }, ligar(el("span"), "textContent", "Separate window", "Vista independiente"), esc));
  vestirMarco(caja, marcoDeId(capa.id));
  capa.append(caja);
  const botones = [...cifras, borrarBtn, abrirBtn, esc, atras, cerrar, teclado];
  capa.tabIndex = -1; // a tap on the dialog's own background keeps the keys here
  // Capture before the frame consumes Enter on buttons: after typing, Enter submits rather than repeating the focused digit.
  capa.addEventListener("keydown", (e) => {
    e.stopPropagation();
    const orden = ordenDeTecla(e, recorriendo);
    if (!orden) return;
    e.preventDefault(); // Enter must not also press the focused button, nor Backspace go back
    if (orden.hacer === "avanzar" || orden.hacer === "retroceder") {
      recorriendo = true;
      const visibles = botones.filter(b => b.checkVisibility?.() ?? true);
      visibles[siguienteBoton(visibles.indexOf(document.activeElement as HTMLButtonElement), visibles.length, orden.hacer === "retroceder")]?.focus();
      return;
    }
    if (e.repeat) return;
    if (orden.hacer === "cifra") { recorriendo = false; cifras["1234567890".indexOf(orden.cifra)]!.click(); }
    else (orden.hacer === "borrar" ? borrarBtn : abrirBtn).click();
  }, { capture: true });

  /** Open the keypad for this lock. Call it inside the click or the key press, like the J4 convention. */
  const abrirTeclado = (id: string): Res => {
    const l = c.cerraduras().find((x) => x.id === id);
    if (!l) return { ok: false, why: `«${id}» no es una cerradura` }; // i18n-ok: developer-facing refusal, the keypad is only opened by a known lock id
    abierto = id; digitos = ""; recorriendo = false; refrescarPantalla();
    nombre.textContent = l.nombre || tx("Lock", "Cerradura");
    ventana.mostrar();
    cifras[0]!.focus();
    return { ok: true };
  };
  c.alCambiar((que) => {
    if (que === "rechazado" && abierto) aviso.textContent = c.estado.ultimoRechazo;
    if (que === "abierta") cerrarTeclado();
    if (que === "cerraduras" && abierto && !c.cerraduras().some((x) => x.id === abierto)) cerrarTeclado(); // removed from under us
  });

  /** The code locks a person whose feet are at (x, y, z) may open now, nearest first (offers for interactuar.ts). */
  const cerca = (x: number, z: number): Oferta[] => ofertasCerradura(c.cerraduras(), x, z, o.pedirClave, abrirTeclado);
  /** A code lock never goes through the plain J4 flow (it has nothing to type there): main.ts's `ofrece` excludes it. */
  const ofrece = (feature: string, key: string): boolean => feature !== "cerradura" || c.cerraduras().find((l) => l.id === key)?.metodo === "llave";

  return { cerca, ofrece, abrirTeclado, cerrarTeclado };
}
