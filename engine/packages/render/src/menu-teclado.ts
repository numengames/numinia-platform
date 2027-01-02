// An in-world keyboard for the VR panel, as pure numbers and state (no three.js, no DOM; tested in test/teclado-vr.test.ts).
// Generic: any piece that needs a typed line in VR (a written answer, a name, a code word) shows it in the menu panel and
// reads the result; this file knows nothing about what is typed. The page gives the line's limit; the panel draws `disposicionTeclado()`
// and each key is an ordinary content button (ray + trigger, or a finger tap), at least BOTON_MIN px square.
// Rows: digits, three rows of letters (with ñ), shift + letters + delete, then close · space · send.
import { CONTENIDO, BOTON_MIN, type Rect } from "./menu-vr.ts";

export type TipoTecla = "letra" | "borrar" | "mayus" | "espacio" | "enviar" | "cerrar";
export type Tecla = { id: string; tipo: TipoTecla; etiqueta: string; rect: Rect };

const FILAS_LETRAS = ["1234567890", "qwertyuiop", "asdfghjklñ", "zxcvbnm"] as const;
export const HUECO_TECLA = 8, PREGUNTA_H = 96, PANTALLA_H = 84, NOTA_H = 44;

/** Where everything sits in the content area (canvas px): the question, the line typed so far, every key, the footnote. */
export type DisposicionTeclado = { pregunta: Rect; pantalla: Rect; teclas: Tecla[]; nota: Rect };

export function disposicionTeclado(): DisposicionTeclado {
  const { x, y, w } = CONTENIDO, G = HUECO_TECLA;
  const kw = Math.floor((w - 9 * G) / 10), alto = BOTON_MIN;
  const pregunta: Rect = { x, y, w, h: PREGUNTA_H };
  const pantalla: Rect = { x, y: y + PREGUNTA_H + G, w, h: PANTALLA_H };
  const y0 = pantalla.y + PANTALLA_H + 16;
  const teclas: Tecla[] = [];
  FILAS_LETRAS.forEach((fila, r) => {
    const letras = [...fila];
    const dentro = r === 3 ? 9 : 10; // the last letter row has shift and delete beside its seven letters
    const ancho = dentro * kw + (dentro - 1) * G, x0 = x + Math.floor((w - ancho) / 2);
    const celdas: { id: string; tipo: TipoTecla; etiqueta: string }[] = letras.map((c) => ({ id: `k:${c}`, tipo: "letra", etiqueta: c }));
    if (r === 3) { celdas.unshift({ id: "mayus", tipo: "mayus", etiqueta: "⇧" }); celdas.push({ id: "borrar", tipo: "borrar", etiqueta: "⌫" }); }
    celdas.forEach((c, i) => teclas.push({ ...c, rect: { x: x0 + i * (kw + G), y: y0 + r * (alto + G), w: kw, h: alto } }));
  });
  const yb = y0 + 4 * (alto + G), lado = 3 * kw + 2 * G, medio = w - 2 * lado - 2 * G;
  teclas.push({ id: "cerrar", tipo: "cerrar", etiqueta: "✕", rect: { x, y: yb, w: lado, h: alto } });
  teclas.push({ id: "espacio", tipo: "espacio", etiqueta: "␣", rect: { x: x + lado + G, y: yb, w: medio, h: alto } });
  teclas.push({ id: "enviar", tipo: "enviar", etiqueta: "↵", rect: { x: x + w - lado, y: yb, w: lado, h: alto } });
  return { pregunta, pantalla, teclas, nota: { x, y: yb + alto + 12, w, h: NOTA_H } };
}

/** What a key press asks of the page: send the line, close the keyboard, or nothing (the line changed). */
export type Efecto = "enviar" | "cerrar" | null;

/** The line being typed. `max` is in bytes (the server's limit), so a long answer is stopped here before it is refused there. */
export function crearTeclado(max: number) {
  let texto = "", mayus = false;
  const enc = new TextEncoder();
  const cabe = (t: string) => enc.encode(t).length <= max;
  return {
    get texto() { return texto; },
    get mayus() { return mayus; },
    /** The text on a key as the panel writes it now (letters follow shift). */
    etiqueta: (t: Tecla): string => (t.tipo === "letra" && mayus ? t.etiqueta.toUpperCase() : t.etiqueta),
    pulsar(id: string): Efecto {
      if (id.startsWith("k:")) {
        const c = id.slice(2), nuevo = texto + (mayus ? c.toUpperCase() : c);
        if (cabe(nuevo)) texto = nuevo;
        mayus = false; // one capital at a time
      } else if (id === "espacio") { if (cabe(`${texto} `) && texto && !texto.endsWith(" ")) texto += " "; }
      else if (id === "borrar") texto = [...texto].slice(0, -1).join("");
      else if (id === "mayus") mayus = !mayus;
      else if (id === "enviar") return "enviar";
      else if (id === "cerrar") return "cerrar";
      return null;
    },
    /** Start again (a new question, or after a send). */
    limpiar(): void { texto = ""; mayus = false; },
  };
}
