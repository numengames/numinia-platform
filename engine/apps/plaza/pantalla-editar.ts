// The «size» part of the «Screen» panel (lazy, with it): width and height in metres, keeping the proportion or not.
// Plain labelled inputs and a submit button (keyboard, touch and screen readers); when it cannot be done it says why.
import { tx } from "../../packages/feature/src/idioma.ts";
import { ANCHO_M, ALTO_M } from "../../features/web/feature.ts";
import { ajuste, boton, campo as entrada, interruptor, nota } from "./piezas.ts";
import { conProporcion, medidasValidas } from "./pantalla-medidas.ts";
import type { Medidas } from "./pantalla-medidas.ts";

export function montarMedidas(textos: (() => void)[], aplicar: (m: Medidas) => void, decir: (t: string) => void) {
  const nodo = <K extends keyof HTMLElementTagNameMap>(tag: K, texto?: () => string): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (texto) textos.push(() => { e.textContent = texto(); });
    return e;
  };
  const campo = (id: string, texto: () => string, min: number, max: number) => {
    const i = entrada({ tipo: "number" }); i.id = id; i.min = String(min); i.max = String(max); i.step = "0.01"; i.inputMode = "decimal";
    const l = ajuste({ nombre: texto(), control: i });
    textos.push(() => { l.querySelector("label")!.textContent = texto(); });
    return { i, l };
  };
  const ancho = campo("pantalla-ancho", () => tx("Width (m)", "Ancho (m)"), ANCHO_M.min, ANCHO_M.max);
  const alto = campo("pantalla-alto", () => tx("Height (m)", "Alto (m)"), ALTO_M.min, ALTO_M.max);
  const proporcion = interruptor(true, () => { if (ancho.i.valueAsNumber > 0 && alto.i.valueAsNumber > 0) base = { ancho: ancho.i.valueAsNumber, alto: alto.i.valueAsNumber }; });
  proporcion.id = "pantalla-proporcion";
  const lProporcion = ajuste({ nombre: "", control: proporcion });
  const enviar = boton(""); enviar.type = "submit";
  const form = nodo("form"); form.noValidate = true;
  const estira = nota("");
  textos.push(() => {
    lProporcion.querySelector("label")!.textContent = tx("Keep the proportion", "Conservar la proporción");
    enviar.textContent = tx("Apply the size", "Aplicar el tamaño");
    estira.textContent = tx("Position and rotation stay fixed. Videos and live shares fit without stretching. On a 3D model, the selected part sets the picture size.", "Se mantienen la posición y el giro. Los vídeos y directos se ajustan sin deformarse. En un modelo 3D, la parte elegida determina el tamaño de la imagen.");
  });
  form.append(ancho.l, alto.l, lProporcion, estira, enviar);
  const titulo = nodo("p", () => tx("Screen size", "Tamaño de la pantalla")); titulo.className = "lb-p";
  const porque = nota(""); porque.id = "pantalla-medidas-no";
  const parte = nodo("section"); parte.append(titulo, porque, form);

  /** The fields are refilled only when the screen or its size changes, so typing is not overwritten by the repaint. */
  let base: Medidas = { ancho: ANCHO_M.defecto, alto: ALTO_M.defecto }, firma = "";
  const escribir = (e: HTMLInputElement, v: number) => { e.value = String(v); };
  const ligar = (uno: HTMLInputElement, otro: HTMLInputElement, lado: keyof Medidas) => uno.addEventListener("input", () => {
    const v = uno.valueAsNumber;
    if (proporcion.checked && v > 0) escribir(otro, conProporcion(base, lado, v)[lado === "ancho" ? "alto" : "ancho"]);
  });
  ligar(ancho.i, alto.i, "ancho"); ligar(alto.i, ancho.i, "alto");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const m = { ancho: ancho.i.valueAsNumber, alto: alto.i.valueAsNumber };
    if (!medidasValidas(m)) return decir(tx(`Width from ${ANCHO_M.min} to ${ANCHO_M.max} m and height from ${ALTO_M.min} to ${ALTO_M.max} m.`, `El ancho va de ${ANCHO_M.min} a ${ANCHO_M.max} m y el alto de ${ALTO_M.min} a ${ALTO_M.max} m.`));
    aplicar(m);
  });

  return {
    parte,
    /** `null` = no screen to resize; a string = why it cannot be done here. */
    pintar(que: { id: string; medidas: Medidas } | string | null): void {
      parte.hidden = que === null;
      if (que === null) { firma = ""; return; }
      form.hidden = typeof que === "string"; porque.hidden = typeof que !== "string";
      if (typeof que === "string") { firma = ""; if (porque.textContent !== que) porque.textContent = que; return; }
      const nueva = `${que.id} ${que.medidas.ancho} ${que.medidas.alto}`;
      if (nueva === firma) return;
      firma = nueva; base = que.medidas;
      escribir(ancho.i, base.ancho); escribir(alto.i, base.alto);
    },
  };
}
