// The «surface» part of the «Screen» panel (lazy, with it): a video screen drawn flat, curved, or on one mesh of a 3D model of the
// world. Plain labelled fields and a submit button (keyboard, touch, screen readers). It only asks: the server decides (it wants
// permission over the video and over the model), and «Done» is said when its state shows it.
import { tx } from "../../packages/feature/src/idioma.ts";
import { ARCO_MAX, MALLA_NOMBRE_MAX } from "../../features/objetos/feature.ts";
import { ajuste, boton, campo as entrada, nota, parrafo } from "./piezas.ts";
import type { EstadoSuperficie } from "../../packages/render/src/index.ts";

type Res = { ok: true } | { ok: false; why: string };
export type Eleccion = { forma: "plana" } | { forma: "curva"; arco: number } | { forma: "malla"; destino: string; malla: string };
type Cosa = Record<string, unknown> & { id: string };
export type OpcionesSuperficie = {
  objetos: { estado: { ultimoRechazo: string }; objeto(id: string): Record<string, unknown> | null; lista(): Cosa[]; superficie(s: Eleccion, id: string): Res };
  render: { mallas(key: string): Promise<string[]>; estado(key: string): EstadoSuperficie | null };
  decir: (t: string) => void;
  repintar: () => void;
};

/** How far from the video a model may stand to be offered (m), and how many are listed. */
export const MODELOS_CERCA_M = 30;
export const MODELOS_MAX = 60;

/** What the server's state says about a video, as the form reads it. */
export function eleccionDe(o: Record<string, unknown>): Eleccion {
  if (o.superficie === "curva") return { forma: "curva", arco: Number(o.superficieArco) };
  if (o.superficie === "malla") return { forma: "malla", destino: String(o.superficieDestino), malla: String(o.superficieMalla) };
  return { forma: "plana" };
}
/** The 3D models near a video, nearest first; the one it uses now is always there. */
export function modelosPara(video: Record<string, unknown>, lista: readonly Cosa[]): Cosa[] {
  const d = (c: Cosa) => Math.hypot(Number(c.x) - Number(video.x), Number(c.y) - Number(video.y), Number(c.z) - Number(video.z));
  const hay = lista.filter((c) => (c.tipo ?? "modelo") === "modelo").map((c) => ({ c, d: d(c) })).sort((a, b) => a.d - b.d).map((e) => ({ ...e, usa: video.superficie === "malla" && e.c.id === video.superficieDestino }));
  return hay.filter((e, i) => e.usa || (e.d <= MODELOS_CERCA_M && i < MODELOS_MAX)).map((e) => e.c);
}
/** Mesh names the server can keep. */
export const mallasQueCaben = (nombres: readonly string[]): string[] => nombres.filter((n) => new TextEncoder().encode(n).length <= MALLA_NOMBRE_MAX);
export const arcoValido = (v: number): boolean => Number.isFinite(v) && Math.abs(v) <= ARCO_MAX && Math.round(v) !== 0;
const igual = (a: Eleccion, b: Eleccion): boolean => JSON.stringify(a) === JSON.stringify(b);

export function montarSuperficie(textos: (() => void)[], o: OpcionesSuperficie) {
  const nodo = <K extends keyof HTMLElementTagNameMap>(tag: K, texto?: () => string, clase = ""): HTMLElementTagNameMap[K] => {
    const e = (tag === "button" ? boton("") : tag === "p" ? clase === "nota" ? nota("") : parrafo("")
      : tag === "input" ? entrada() : document.createElement(tag)) as HTMLElementTagNameMap[K];
    if (texto) textos.push(() => { e.textContent = texto(); });
    return e;
  };
  const campo = <T extends HTMLElement>(id: string, texto: () => string, control: T): HTMLElement => {
    control.id = id; control.classList.add("lb-campo");
    const f = ajuste({ nombre: texto(), control });
    textos.push(() => { f.querySelector("label")!.textContent = texto(); });
    return f;
  };
  const opcion = (valor: string, texto?: () => string) => { const op = nodo("option", texto); op.value = valor; return op; };
  const forma = nodo("select");
  forma.append(opcion("plana", () => tx("Flat, frameless", "Plana, sin marco")), opcion("curva", () => tx("Curved, frameless", "Curva, sin marco")), opcion("malla", () => tx("On a 3D model", "Sobre un modelo 3D")));
  const arco = nodo("input"); arco.type = "number"; arco.min = String(-ARCO_MAX); arco.max = String(ARCO_MAX); arco.step = "1"; arco.inputMode = "numeric"; arco.value = "60";
  const modelo = nodo("select"), malla = nodo("select");
  const fForma = campo("pantalla-forma", () => tx("Shape", "Forma"), forma);
  const fArco = campo("pantalla-arco", () => tx("Curve (degrees)", "Curva (grados)"), arco);
  const notaArco = nodo("p", () => tx(`From ${-ARCO_MAX} to ${ARCO_MAX}. Positive wraps around whoever looks at the front; negative bends away.`, `De ${-ARCO_MAX} a ${ARCO_MAX}. Positiva: envuelve a quien la mira de frente; negativa: se curva hacia atrás.`), "nota"); notaArco.id = "pantalla-arco-nota"; arco.setAttribute("aria-describedby", notaArco.id);
  const fModelo = campo("pantalla-modelo", () => tx("3D model", "Modelo 3D"), modelo);
  const fMalla = campo("pantalla-malla", () => tx("Part that shows the video", "Parte que muestra el vídeo"), malla);
  const notaMalla = nodo("p", undefined, "nota"); notaMalla.setAttribute("role", "status");
  const notaWeb = nodo("p", () => tx("A web page on this screen is always shown flat.", "Una página web en esta pantalla se ve siempre plana."), "nota");
  const enviar = nodo("button", () => tx("Apply the shape", "Aplicar la forma")); enviar.type = "submit";
  const form = nodo("form"); form.noValidate = true; form.append(fForma, fArco, notaArco, fModelo, fMalla, notaMalla, notaWeb, enviar);
  const parte = nodo("section"); parte.append(nodo("p", () => tx("Screen surface:", "Superficie de la pantalla:")), form); parte.hidden = true;

  let video = "", base = "", lista = "", pedidas = "", mallas: string[] | null = null, fallo = false;
  const llenar = (s: HTMLSelectElement, opciones: readonly (readonly [string, string])[], elegida: string) => {
    s.replaceChildren(...opciones.map(([v, t]) => { const op = document.createElement("option"); op.value = v; op.textContent = t; return op; }));
    if (opciones.some(([v]) => v === elegida)) s.value = elegida;
  };
  /** The parts of the chosen model, read once; an answer that comes after another choice is dropped. */
  function traerMallas(elegida = ""): void {
    const id = modelo.value;
    pedidas = id; mallas = null; fallo = false; llenar(malla, [], "");
    if (!id) return;
    o.render.mallas(id).then((l) => { if (pedidas !== id) return; mallas = mallasQueCaben(l); llenar(malla, mallas.map((n) => [n, n] as const), elegida); })
      .catch(() => { if (pedidas === id) { mallas = []; fallo = true; } }).finally(() => ver());
  }
  function ver(): void {
    const f = forma.value;
    fArco.hidden = notaArco.hidden = f !== "curva"; fModelo.hidden = fMalla.hidden = notaMalla.hidden = f !== "malla";
    const t = !modelo.value ? tx("There is no 3D model near this screen.", "No hay ningún modelo 3D cerca de esta pantalla.")
      : fallo ? tx("The model could not be read.", "No se ha podido leer el modelo.")
      : mallas === null ? tx("Reading the model…", "Leyendo el modelo…")
      : !mallas.length ? tx("This model has no part that can show a video: it needs a named part with its own UV map.", "Este modelo no tiene ninguna parte que pueda mostrar un vídeo: hace falta una parte con nombre y mapa UV propio.")
      : o.render.estado(video) === "fallo" ? tx("The part saved for this video is not available: it is shown flat.", "La parte guardada para este vídeo no está disponible: se ve en plano.")
      : tx("The sound still comes from the screen's own place.", "El sonido sigue saliendo del sitio de la pantalla.");
    if (notaMalla.textContent !== t) notaMalla.textContent = t;
    enviar.disabled = f === "malla" && !malla.value;
  }
  forma.addEventListener("change", () => { if (forma.value === "malla" && pedidas !== modelo.value) traerMallas(); ver(); });
  modelo.addEventListener("change", () => { traerMallas(); ver(); });
  malla.addEventListener("change", ver);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = video, f = forma.value, grados = Math.round(arco.valueAsNumber);
    if (f === "curva" && !arcoValido(grados)) return o.decir(tx(`Give the curve in degrees, from ${-ARCO_MAX} to ${ARCO_MAX}, and not 0.`, `Indica la curva en grados, de ${-ARCO_MAX} a ${ARCO_MAX}, y distinta de 0.`));
    if (f === "malla" && !malla.value) return;
    const quiero: Eleccion = f === "curva" ? { forma: "curva", arco: grados } : f === "malla" ? { forma: "malla", destino: modelo.value, malla: malla.value } : { forma: "plana" };
    o.objetos.estado.ultimoRechazo = "";
    o.decir(tx("Sending…", "Enviando…"));
    const r = o.objetos.superficie(quiero, id);
    if (!r.ok) return o.decir(r.why);
    setTimeout(() => { // the server answers with a new state or a refusal
      const v = o.objetos.objeto(id);
      o.decir(o.objetos.estado.ultimoRechazo || (v && igual(eleccionDe(v), quiero) ? tx("Done: everyone sees the new shape.", "Hecho: todos ven la nueva forma.") : tx("The server has not confirmed it yet.", "El servidor todavía no lo ha confirmado.")));
      o.repintar();
    }, 600);
  });

  return {
    parte,
    /** `key` = the video screen the panel is on; null = none, or this person may not build here. */
    pintar(key: string | null): void {
      const v = key ? o.objetos.objeto(key) : null;
      parte.hidden = !v;
      if (!key || !v) { video = ""; base = ""; return; }
      const e = eleccionDe(v), modelos = modelosPara(v, o.objetos.lista()), nueva = `${key} ${JSON.stringify(e)}`, otra = nueva !== base;
      const opciones = modelos.map((m) => [m.id, `${String(m.nombre || tx("unnamed", "sin nombre"))} (${m.id})`] as const), firma = JSON.stringify(opciones);
      // the fields are refilled only when the video or its saved surface changes, so a choice is not undone by the repaint
      if (firma !== lista) { const antes = modelo.value; lista = firma; llenar(modelo, opciones, antes); }
      if (otra) {
        video = key; base = nueva; forma.value = e.forma;
        if (e.forma === "curva") arco.value = String(e.arco);
        if (e.forma === "malla") { modelo.value = e.destino; traerMallas(e.malla); }
      }
      if (forma.value === "malla" && pedidas !== modelo.value) traerMallas();
      ver();
    },
  };
}
