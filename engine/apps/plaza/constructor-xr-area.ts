// A sound's own area in the headset: the inspector's controls (constructor-area.ts), one at a time, on the panel VR already has for
// conversations (four rows: ray + trigger, or right stick + A/X; B closes). Each press is one order and one undo step; what the panel
// says is always what the server holds. It never takes the panel from a conversation. Tested in test/media-areas-xr.test.ts.
// The last setting is where the sound comes from (constructor-xr-emisor.ts): browsed first, sent with «use this».
import { tx } from "../../packages/feature/src/idioma.ts";
import { areaDe, soundBounds, TOPES_AREA } from "./constructor-area.ts";
import { crearFuenteVR, hayEmisor } from "./constructor-xr-emisor.ts";
import type { ClienteEmisor } from "./constructor-xr-emisor.ts";
import { crearVideoVR, type ClienteVideoVR } from "./constructor-xr-video.ts";
import type { CambioArea, Obj, Res } from "./constructor-tipos.ts";

type Dialogo = { nombre: string; texto: string; opciones: string[] } | null;
export type VistaArea = {
  vr: { dialogo?(d: Dialogo): void; nota?(t: string): void; onElegir?(fn: (n: number) => void): unknown; estadoPaneles?(): { dialogo?: boolean } };
  manos?: { on?(fn: (e: { tipo: string; fila?: number }) => void): unknown };
};
type Cliente = ClienteEmisor & ClienteVideoVR & {
  area?(cambio: CambioArea, id?: string): Res;
  estado?: { ultimoRechazo?: string; seleccionado?: string };
  escuchar?(fn: (que: string) => void): () => void;
};
type Campo = "forma" | "escucha" | "inicio" | "borde" | "altura" | "emisor";

const FORMAS = ["auto", "esfera", "cupula", "cilindro"] as const, ESCUCHAS = ["espacial", "uniforme"] as const;
const PASOS = { inicio: 0.1, borde: 0.25, altura: 0.5 } as const;
const campos = (o: Obj): Campo[] => { const { ver } = areaDe(o); return (["forma", "escucha", "inicio", "borde", "altura"] as const).filter((c) => c === "forma" || ver[c]); };
const numero = (x: number): string => { const s = String(Math.round(x * 100) / 100); return tx(s, s.replace(".", ",")); };

const nombre = (c: Campo): string => ({ forma: tx("Area shape", "Forma del área"), escucha: tx("Listening", "Escucha"), inicio: tx("Starts to fade at", "Empieza a bajar en"), borde: tx("Soft edge", "Borde suave"), altura: tx("Cylinder height", "Altura del cilindro"), emisor: tx("Comes out of", "Sale de") })[c];
function valor(o: Obj, c: Exclude<Campo, "emisor">): string {
  const a = areaDe(o);
  if (c === "forma") return { auto: tx("sphere with fading (as always)", "esfera con caída (la de siempre)"), esfera: tx("sphere", "esfera"), cupula: tx("dome", "cúpula"), cilindro: tx("cylinder", "cilindro") }[a.forma];
  if (c === "escucha") return a.escucha === "uniforme" ? tx("the same everywhere inside", "igual en toda el área") : tx("with direction, fading with distance", "con dirección y caída con la distancia");
  if (c === "inicio") return tx(`${Math.round(a.inicio * 100)} % of the radius`, `${Math.round(a.inicio * 100)} % del radio`);
  return `${numero(a[c])} m`;
}
/** The value one step down (−1) or up (+1): lists go round, numbers stop at their bounds. */
function paso(o: Obj, c: Exclude<Campo, "emisor">, dir: -1 | 1): CambioArea | null {
  const a = areaDe(o);
  const otro = <T>(l: readonly T[], v: T): T => l[(l.indexOf(v) + dir + l.length) % l.length]!;
  if (c === "forma") return { forma: otro(FORMAS, a.forma) };
  if (c === "escucha") return { escucha: otro(ESCUCHAS, a.escucha) };
  const [min, max] = TOPES_AREA[c], v = Math.round(Math.max(min, Math.min(max, a[c] + dir * PASOS[c])) * 100) / 100;
  return v === a[c] ? null : { [c]: v };
}

export function crearAreaVR(c: Cliente, view: VistaArea, puede: () => boolean) {
  let id = "", campo: Campo = "forma", firma = "", ajeno = false, pedido = false;
  const mostrar = view.vr.dialogo?.bind(view.vr);
  const fuente = crearFuenteVR(c);
  const video = crearVideoVR(c, s => view.vr.nota?.(s));
  let esVideo = false;
  const vigente = () => puede() && (c.estado?.seleccionado === undefined || c.estado.seleccionado === id);
  const todos = (o: Obj): Campo[] => (hayEmisor(c) ? [...campos(o), "emisor"] : campos(o));
  // a source the server refuses says why here: the inspector that would show it is not open in a headset
  const dejarDeOir = c.escuchar?.((que) => {
    const pendiente = video.pendiente();
    if (pendiente) video.respuesta(c.objeto(pendiente), esVideo ? id : "", que === "rechazado" ? c.estado?.ultimoRechazo ?? "" : undefined);
    if (id && esVideo) {
      const o = c.objeto(id);
      if (!vigente() || !o || !video.sirve(o)) { cerrar(); return; }
      if (que === "estado" || que === "hecho" || que === "rechazado" || que === "permiso" || que === "relojVideo") {
        video.actualizar(o);
        if (que === "rechazado" && video.enMando()) video.rechazoMando();
        pintar();
      }
      return;
    }
    if (pedido && que === "rechazado") view.vr.nota?.(tx(`No: ${c.estado?.ultimoRechazo ?? ""}`, `No: ${c.estado?.ultimoRechazo ?? ""}`));
    if (que === "rechazado" || que === "hecho") pedido = false;
  });
  // whoever else shows or closes a conversation takes the panel: from then on the presses are theirs
  if (mostrar) view.vr.dialogo = (d) => { ajeno = !!d; id = ""; mostrar(d); };

  function cerrar(): boolean {
    if (!id) return false;
    id = ""; mostrar?.(null); return true;
  }
  function pintar(): void {
    if (!id) return;
    const o = c.objeto(id);
    if (!o || !vigente() || (esVideo ? !video.sirve(o) : o.tipo !== "sonido")) { cerrar(); return; }
    const d = esVideo ? video.dialogo(o) : dialogoSonido(o);
    const f = JSON.stringify(d);
    if (f !== firma) { firma = f; mostrar?.(d); }
  }
  function dialogoSonido(o: Obj) {
    const lista = todos(o);
    if (!lista.includes(campo)) campo = "forma";
    const cifra = campo !== "forma" && campo !== "escucha" && campo !== "emisor";
    const bounds = campo === "borde" || campo === "altura" ? soundBounds(o) : "";
    const aviso = campo !== "emisor" && areaDe(o).soloBurbuja ? `. ${tx("The shape only limits who hears it when it is heard only inside the bubble.", "La forma solo limita quién lo oye si se oye solo dentro de la burbuja.")}` : bounds ? `. ${bounds}` : "";
    return {
      nombre: campo === "emisor" ? tx("Source of the sound", "De dónde sale el sonido") : tx("Sound area", "Área de sonido"),
      texto: `${String(o.nombre ?? "")} · ${lista.indexOf(campo) + 1}/${lista.length} · ${nombre(campo)}: ${campo === "emisor" ? fuente.valor(o) : valor(o, campo)}${aviso}`, // i18n-ok: composed from translated parts
      opciones: [cifra ? tx("Less", "Menos") : tx("Previous", "Anterior"), cifra ? tx("More", "Más") : tx("Next", "Siguiente"), campo === "emisor" && fuente.pendiente(o) ? tx("Use this source", "Usar esta fuente") : tx("Another setting", "Otro ajuste"), tx("Close", "Cerrar")],
    };
  }
  function elegir(n: number): void {
    if (!id || !vigente()) return;
    const o = c.objeto(id);
    if (!o) return;
    if (esVideo) {
      if (n === 4 && !video.enMando()) { cerrar(); view.vr.nota?.(tx("Video source closed.", "Origen de vídeo cerrado.")); }
      else if (video.sirve(o)) { video.elegir(o, n); pintar(); }
      return;
    }
    if (n === 4) { cerrar(); view.vr.nota?.(tx("Sound area closed.", "Área de sonido cerrada.")); return; }
    if (n === 3 && campo === "emisor" && fuente.pendiente(o)) {
      const r = fuente.usar(o);
      if (r) { pedido = r.ok; view.vr.nota?.(r.ok ? tx("Source sent.", "Fuente enviada.") : tx(`No: ${r.why}`, `No: ${r.why}`)); pintar(); }
      return;
    }
    if (n === 3) { const l = todos(o); campo = l[(l.indexOf(campo) + 1) % l.length]!; fuente.olvidar(); pintar(); view.vr.nota?.(nombre(campo)); return; }
    if (n !== 1 && n !== 2) return;
    if (campo === "emisor") { const dicho = fuente.paso(o, n === 1 ? -1 : 1); pintar(); view.vr.nota?.(dicho); return; }
    const cambio = paso(o, campo, n === 1 ? -1 : 1);
    if (!cambio) { view.vr.nota?.(tx("That is the limit.", "Ese es el límite.")); return; }
    const r = c.area?.(cambio, id);
    if (r) view.vr.nota?.(r.ok ? tx(`${nombre(campo)} changed.`, `${nombre(campo)}: cambiado.`) : tx(`No: ${r.why}`, `No: ${r.why}`));
  }
  view.vr.onElegir?.(elegir); // A/X on the marked row
  view.manos?.on?.((e) => { if (e.tipo === "panel" && e.fila) elegir(e.fila); }); // a ray and the trigger on a row

  const sirve = (o: Obj | null): boolean => !!mostrar && ((!!c.area && o?.tipo === "sonido") || video.sirve(o));
  return {
    /** Is there a panel to offer for this object? */
    sirve,
    abrir(cosa: string): boolean {
      // `estadoPaneles` also sees a conversation that was open before this module loaded
      const o = c.objeto(cosa);
      if (ajeno || id || view.vr.estadoPaneles?.().dialogo || !puede() || !o || !sirve(o)) return false;
      esVideo = video.sirve(o);
      if (esVideo) { pedido = false; video.abrir(o); }
      id = cosa; campo = "forma"; firma = ""; fuente.olvidar(); pintar(); return true;
    },
    /** A thing pointed at while choosing the source: true = taken as the candidate, so the hands must not select it. */
    apuntar(cosa: string): boolean {
      if (id && esVideo && vigente() && cosa !== id) {
        const destino = c.objeto(id);
        if (destino) { video.apuntar(destino, cosa); pintar(); return true; }
      }
      const o = id && campo === "emisor" && puede() && cosa !== id ? c.objeto(id) : null;
      const dicho = o ? fuente.apuntar(o, cosa) : "";
      if (!dicho) return false;
      pintar(); view.vr.nota?.(dicho); return true;
    },
    parar(): void { cerrar(); dejarDeOir?.(); },
    cerrar,
    /** Each frame: repaints when the object changes; closes when the selection leaves it. */
    cuadro(seleccionado: string): void {
      if (!id) return;
      if (seleccionado !== id || !puede()) cerrar();
      else if (!esVideo) pintar(); // video updates come from the client, not a zone scan every frame
    },
  };
}