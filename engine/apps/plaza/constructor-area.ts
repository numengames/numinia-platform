// The inspector's controls for a sound's own area (features/objetos `area`): its shape, how it is heard, where it starts to fall, the soft edge
// and the cylinder's height. The radius and the volume are the inspector's own rows. Each change is one order (one undo step), sent when the
// control is let go. Tested in test/media-oyente.test.ts.
import { alCambiarIdioma, ligar, tx } from "../../packages/feature/src/idioma.ts";
import { bordeUtil, dibujoDeArea, radioDeSonido } from "../../packages/render/src/area-sonora.ts";
import { el } from "./dom.ts";
import type { CambioArea, Obj } from "./constructor-tipos.ts";

type Par = readonly [string, string];

// the bounds are LIMITES_AREA of features/objetos (only composition roots import features/; the test compares them)
export const TOPES_AREA = { altura: [0.5, 50], borde: [0, 50], inicio: [0, 1] } as const;

/** A sound's area with its defaults, and which of its controls apply: one rule for the inspector and the headset panel. */
export function areaDe(o: Obj) {
  const forma = String(o.areaForma ?? "auto") as NonNullable<CambioArea["forma"]>, escucha = String(o.areaEscucha ?? "espacial") as NonNullable<CambioArea["escucha"]>;
  const propia = forma !== "auto";
  return {
    forma, escucha, altura: Number(o.areaAltura ?? 3), borde: Number(o.areaBorde ?? 1), inicio: Number(o.areaInicio ?? 0.5),
    ver: { escucha: propia, borde: propia, altura: forma === "cilindro", inicio: propia && escucha !== "uniforme" },
    soloBurbuja: propia && (o.alcance ?? "burbuja") !== "burbuja",
  };
}

/** Text equivalent of the editor overlay, including a soft edge clipped to fit. */
export function soundBounds(o: Obj): string {
  const a = areaDe(o), y = Number(o.y), scale = Number(o.sx);
  if (a.forma === "auto" || a.soloBurbuja || !Number.isFinite(y) || !Number.isFinite(scale)) return "";
  const area = { ...a, forma: a.forma }, r = radioDeSonido(scale);
  const shape = dibujoDeArea(area, r);
  const metres = (n: number) => { const s = String(Math.round(n * 1000) / 1000); return tx(s, s.replace(".", ",")); };
  const low = metres(y - (a.forma === "esfera" ? r : 0));
  const high = metres(y + shape.sy), edge = metres(bordeUtil(area, r));
  return tx(`Ear height: ${low} to ${high} m. Effective edge: ${edge} m.`, `Altura del oído: de ${low} a ${high} m. Borde efectivo: ${edge} m.`);
}

export function crearControlesArea(enviar: (cambio: CambioArea, hecho: string) => void, aviso: (t: string) => void) {
  const T = (en: string, es: string) => ligar(document.createElement("span"), "textContent", en, es);
  const lista = (s: HTMLSelectElement, filas: [string, Par][]) => { for (const [v, [en, es]] of filas) s.append(ligar(el("option", { value: v }), "textContent", en, es)); return s; };
  const forma = lista(el("select"), [["auto", ["sphere with fading (as always)", "esfera con caída (la de siempre)"]], ["esfera", ["sphere", "esfera"]], ["cupula", ["dome", "cúpula"]], ["cilindro", ["cylinder", "cilindro"]]]); // i18n-ok: [English, Spanish] pairs
  const escucha = lista(el("select"), [["espacial", ["with direction, fading with distance", "con dirección y caída con la distancia"]], ["uniforme", ["the same everywhere inside", "igual en toda el área"]]]); // i18n-ok: [English, Spanish] pairs
  const topes = (k: keyof typeof TOPES_AREA) => ({ min: String(TOPES_AREA[k][0]), max: String(TOPES_AREA[k][1]) });
  const altura = el("input", { type: "number", ...topes("altura"), step: "0.1" });
  const borde = el("input", { type: "number", ...topes("borde"), step: "0.1" });
  const inicio = el("input", { type: "range", ...topes("inicio"), step: "0.01" });
  const cuanto = el("output");
  const porciento = () => { cuanto.textContent = `${Math.round(Number(inicio.value) * 100)} %`; inicio.setAttribute("aria-valuetext", cuanto.textContent); };
  const lForma = el("label", {}, T("Area shape ", "Forma del área "), forma);
  const lEscucha = el("label", {}, T("Listening ", "Escucha "), escucha);
  const lAltura = el("label", {}, T("Cylinder height (m) ", "Altura del cilindro (m) "), altura);
  const lInicio = el("label", {}, T("Starts to fade at (share of the radius) ", "Empieza a bajar en (parte del radio) "), inicio, cuanto);
  const lBorde = el("label", {}, T("Soft edge (m) ", "Borde suave (m) "), borde);
  const nota = el("p");
  alCambiarIdioma(() => { nota.textContent = tx("The shape only limits who hears it when it is heard only inside the bubble.", "La forma solo limita quién lo oye si se oye solo dentro de la burbuja."); });
  const bounds = el("output");
  let current: Obj | null = null;
  const describe = () => {
    const text = current ? soundBounds(current) : "";
    if (bounds.textContent !== text) bounds.textContent = text;
    bounds.hidden = !text;
  };
  alCambiarIdioma(describe);
  const caja = el("fieldset", { hidden: true }, ligar(el("legend"), "textContent", "Sound area", "Área de sonido"), lForma, lEscucha, lAltura, lInicio, lBorde, bounds, nota);

  const numero = (i: HTMLInputElement, clave: "altura" | "borde" | "inicio", hecho: () => string) => i.addEventListener("change", () => {
    const v = Number(i.value);
    if (i.value.trim() === "" || !Number.isFinite(v)) return aviso(tx("That is not a number.", "Eso no es un número."));
    enviar({ [clave]: Math.max(Number(i.min), Math.min(Number(i.max), v)) }, hecho());
  });
  forma.addEventListener("change", () => enviar({ forma: forma.value as CambioArea["forma"] }, tx("Area shape changed.", "Forma del área cambiada.")));
  escucha.addEventListener("change", () => enviar({ escucha: escucha.value as CambioArea["escucha"] }, tx("Listening changed.", "Escucha cambiada.")));
  numero(altura, "altura", () => tx("Height changed.", "Altura cambiada."));
  numero(borde, "borde", () => tx("Soft edge changed.", "Borde suave cambiado."));
  numero(inicio, "inicio", () => tx("Fading changed.", "Caída cambiada."));
  inicio.addEventListener("input", porciento);

  return {
    el: caja,
    /** Show the chosen object's area (nothing for what is not a sound). A control in use keeps what the person is writing. */
    pintar(o: Obj | null): void {
      caja.hidden = o?.tipo !== "sonido";
      current = caja.hidden ? null : o;
      describe();
      if (!o || caja.hidden) return;
      const poner = (i: HTMLInputElement | HTMLSelectElement, v: unknown) => { if (document.activeElement !== i) i.value = String(v); };
      const a = areaDe(o);
      poner(forma, a.forma); poner(escucha, a.escucha); poner(altura, a.altura); poner(borde, a.borde); poner(inicio, a.inicio);
      porciento();
      lEscucha.hidden = !a.ver.escucha; lBorde.hidden = !a.ver.borde; lAltura.hidden = !a.ver.altura; lInicio.hidden = !a.ver.inicio;
      nota.hidden = !a.soloBurbuja;
    },
  };
}
