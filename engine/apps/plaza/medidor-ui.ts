// medidor-ui (MIS-200 t_ee19c84b): the live frame meter's face. One API (`__numinia.medidorVivo`) and one overlay, both cheap:
//  - the ring of the last frames is always filled (five numbers a frame, no allocation) so a check can read it at any time;
//  - the overlay (`?medidor`, or `encender(true)`) rewrites one <pre> once a second and asks the view for the draw-call census
//    (a scene walk, only while it is on); in a headset the VR panel gets one short line instead;
//  - switched off, nothing is drawn, walked or written to the DOM;
//  - it sits at the top, clear of the stick, the jump button and the chat at the bottom; on a narrow screen
//    (a phone) it keeps to its first line, so it never covers the controls it is measuring;
//  - while nothing moves the page draws at its rest rate on purpose (a cool phone): the line says so, so a low number
//    there is read as rest, not as a slow device.
import { crearMedidorVivo, lineaMedidor, lineaMedidorCorta, lineasCenso } from "../../packages/render/src/index.ts";
import { CATEGORIAS, type Censo, type MedidorVivo } from "../../packages/render/src/medidor-vivo.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";

// The renderer's diagnostic strings are Spanish. Use the same counters, not a translation of a formatted line.
function census(c: Censo): string[] {
  const names: Record<typeof CATEGORIAS[number], string> = {
    mapa: "map", objetos: "objects", personas: "people", manos: "hands", ancestros: "ancestors", elementos: "elements",
    lotes: "batches", fijados: "fixed", pesca: "fishing", nombres: "names", "ui-vr": "VR interface", otros: "other",
  };
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  const lines = [`${count(c.piezas, "part")} · ~${count(c.llamadas, "draw call")} (${count(c.ojos, "eye")})${c.resto ? ` · +${c.resto} outside the scene (shadows, effects, sky)` : ""}`];
  for (const k of CATEGORIAS) {
    const f = c.porCategoria[k];
    if (f.piezas) lines.push(`  ${names[k]}: ${f.llamadas} (${count(f.piezas, "part")}, ${count(f.materiales, "material")}${f.transparentes ? `, ${f.transparentes} transparent` : ""}${f.instanciadas ? `, ${f.instanciadas} instanced` : ""})`);
  }
  return lines;
}

export const REFRESCO_MEDIDOR_MS = 1000;
/** Narrower than this (CSS px) the overlay shows only its first line: a phone in portrait. */
export const MEDIDOR_ESTRECHO_PX = 600;

/** The overlay's text: the meter line (with «at rest» when the page is drawing at its rest rate on purpose) and, on a
 * wide screen, the draw-call census under it. */
export function textoMedidor(linea: string, censo: readonly string[], o: { reposo: boolean; topeFps: number; estrecho: boolean; ritmo?: string; en?: boolean }): string {
  const limite = Math.round(o.topeFps);
  const primera = !o.reposo ? linea : o.en ? `at rest (nothing moving: limit ${limite} fps) · ${linea}` : `en reposo (nada se mueve: tope ${limite} fps) · ${linea}`;
  return o.estrecho ? primera : [primera, ...(o.ritmo ? [o.ritmo] : []), ...censo].join("\n"); // FPS1: the pacing verdict under the meter line
}

export function montarMedidor(o: { activo: boolean; view: { censo(): unknown }; documento?: Document }) {
  const vivo: MedidorVivo = crearMedidorVivo();
  const doc = o.documento ?? (typeof document !== "undefined" ? document : undefined);
  let encendido = o.activo, pre: HTMLPreElement | null = null, ultimo = 0;
  const asegurar = (): void => {
    if (pre || !doc) return;
    pre = doc.createElement("pre");
    pre.id = "medidor";
    pre.className = "lb-mono";
    doc.body.appendChild(pre);
  };
  const textoCenso = (): string[] => {
    const c = o.view.censo() as Censo | null;
    if (!c) return [tx("Counting objects…", "Contando objetos…")];
    return idiomaActivo() === "en" ? census(c) : lineasCenso(c);
  };
  return {
    vivo,
    get activo(): boolean { return encendido; },
    encender(si: boolean): void { encendido = si; if (!si && pre) { pre.remove(); pre = null; } },
    /** A drawn frame (called by the page's loop). */
    cuadro: vivo.cuadro,
    /** The overlay, at most once a second; a no-op when off. `reposo`: the page is drawing at its rest rate on purpose
     * (nothing moves), `topeFps` the rate it aims at now. */
    pintar(ahora: number, estado: { reposo: boolean; topeFps: number; ritmo?: string } = { reposo: false, topeFps: 0 }): void {
      if (!encendido || ahora - ultimo < REFRESCO_MEDIDOR_MS) return;
      ultimo = ahora; asegurar();
      const estrecho = (doc?.defaultView?.innerWidth ?? Infinity) < MEDIDOR_ESTRECHO_PX;
      if (!pre) return;
      const r = vivo.resumen(), en = idiomaActivo() === "en";
      const linea = !en ? lineaMedidor(r) : !r.cuadros ? tx("No frames yet", "Aún no hay cuadros")
        : `${r.fps} fps · frame ${r.cuadroMs.p50}/${r.cuadroMs.p99} ms · gaps ${r.huecos} (max ${r.huecoMaxMs} ms) · draw calls ${r.llamadas.ultima} · programs ${r.programas} · late compilations ${r.compilesTardios}`;
      pre.textContent = textoMedidor(linea, estrecho ? [] : textoCenso(), { ...estado, estrecho, en });
    },
    /** The line for the VR panel: empty while off. */
    lineaVR(): string[] { return encendido ? [lineaMedidorCorta(vivo.resumen())] : []; },
    /** For checks: the window's numbers and the census of the last asked frame. */
    resumen: () => vivo.resumen(),
    censo: () => o.view.censo(),
    reiniciar: () => vivo.reiniciar(),
  };
}
