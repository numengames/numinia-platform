// The «E · …» prompt on the screen, following what it names. Fetched with interactuar-pieza.ts (the first time something is within reach).
// interactuar-sitio.ts decides WHERE (pure); this file only feeds it and writes the result: two CSS variables and one class, so the button
// is never rebuilt and keeps its focus while it moves. It runs once per drawn frame, only while the prompt (or the AI's pill) is on
// screen, and writes only when the pixel changed. The engine gives the page no per-frame signal on a computer, hence the one rAF loop.
// Cost rules (F39): a still frame reads the page once (the projection) and decides nothing (same inputs as the last frame = same place);
// what is measured in the page (pieces in the way, whether the prompt is shown) is re-read four times a second, never per frame.
// Touch screens and headsets never get here (the phone has its action button; a headset shows no prompt on the page).
import { OCUPADOS } from "./anclar.ts";
import { sitioAviso, sitioPildora, ALTURA_PERSONA, type Caja, type Punto, type Talla } from "./interactuar-sitio.ts";

const SOBRE = "sobre-cosa";
/** The pieces the prompt must not cover (the visible ones; the AI's console counts, its pill does not). */
const ESTORBOS = [...OCUPADOS.filter((s) => s !== "#interactuar" && s !== "#mision-ahora"), "#consola-ia", "#gente-tarjeta", "#subtitulos"].join(",");
const REFRESCO_MS = 250;

type Mundo = { x: number; y: number; z: number };
type Decidido = { aviso: Punto | null; pildora: Punto | null };
export type OpcionesAnclaje = {
  view: { puntoEnPantalla?(x: number, y: number, z: number): Punto | null };
  boton: HTMLElement;
  /** Where the AI `ia` stands (feet), or null. */
  remota?: (ia: number) => Mundo | null;
  /** The pill of «Enter the bubble», when it exists. */
  pildora?: () => HTMLElement | null;
  ahora?: () => number;
};

export function crearAnclaje(o: OpcionesAnclaje) {
  const { view, boton } = o;
  const ahora = o.ahora ?? ((): number => performance.now());
  let punto: Mundo | null = null, corriendo = false, sucio = true, ocupado: Caja[] = [], ocupadoEn = -Infinity, ocupadoFirma = "", ultimo = "", decidido: Decidido | null = null;
  const activos = new Set<HTMLElement>(), medidas = new Map<HTMLElement, { w: number; h: number }>(), escrito = new Map<HTMLElement, string>();
  const vistos = new WeakMap<HTMLElement, number>(); // when each element was last seen drawn

  const visible = (e: HTMLElement | null): e is HTMLElement => !!e && !e.hidden && e.getClientRects().length > 0;
  /** `visible` for the frame loop: «drawn» is trusted for a quarter of a second (a piece that just went away only costs a write to
   *  something invisible); «not drawn» is always checked again, so a prompt that appears is never a frame late. The `hidden` attribute is free. */
  const presente = (e: HTMLElement | null, t: number): e is HTMLElement => {
    if (!e || e.hidden) return false;
    const v = vistos.get(e);
    if (v !== undefined && t - v < REFRESCO_MS) return true;
    if (e.getClientRects().length === 0) { vistos.delete(e); return false; }
    vistos.set(e, t); return true;
  };
  const desactivar = (e: HTMLElement): void => {
    if (!activos.delete(e)) return;
    e.classList.remove(SOBRE); e.style.removeProperty("--aviso-x"); e.style.removeProperty("--aviso-y"); escrito.delete(e); medidas.delete(e);
  };
  const activar = (e: HTMLElement): void => { if (!activos.has(e)) { activos.add(e); e.classList.add(SOBRE); sucio = true; } };
  const escribir = (e: HTMLElement, p: Punto): void => {
    const v = `${p.x},${p.y}`;
    if (escrito.get(e) === v) return; // only when the pixel changed
    escrito.set(e, v);
    e.style.setProperty("--aviso-x", `${p.x}px`); e.style.setProperty("--aviso-y", `${p.y}px`);
  };
  const medir = (e: HTMLElement): { w: number; h: number } => {
    let m = medidas.get(e);
    if (!m || sucio) { m = { w: e.offsetWidth, h: e.offsetHeight }; medidas.set(e, m); }
    return m;
  };
  const estorbos = (t: number): Caja[] => {
    if (t - ocupadoEn < REFRESCO_MS) return ocupado;
    ocupadoEn = t;
    ocupado = [...document.querySelectorAll<HTMLElement>(ESTORBOS)]
      .filter((e) => !e.contains(boton) && !boton.contains(e) && visible(e) && getComputedStyle(e).visibility !== "hidden")
      .map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }).filter((r) => r.w > 0 && r.h > 0);
    ocupadoFirma = ocupado.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join("|"); // part of the inputs the place is decided from
    return ocupado;
  };
  /** The screen point over the head of the AI the pill belongs to. */
  const cabezaDe = (pil: HTMLElement): Punto | null => {
    const ia = Number(pil.dataset?.ia), w = Number.isFinite(ia) ? o.remota?.(ia) : null;
    return w ? view.puntoEnPantalla?.(w.x, w.y + ALTURA_PERSONA, w.z) ?? null : null;
  };

  const paso = (): void => {
    const t = ahora(), pil = o.pildora?.() ?? null, verPil = presente(pil, t), verAviso = !!punto && presente(boton, t);
    if (document.hidden || (!verPil && !verAviso)) { for (const e of [...activos]) desactivar(e); corriendo = false; return; }
    const ancla = verAviso ? view.puntoEnPantalla?.(punto!.x, punto!.y, punto!.z) ?? null : null, cabeza = verPil ? cabezaDe(pil!) : null;
    if (ancla) activar(boton); else desactivar(boton); // nowhere known (a seat, behind the camera): back above the bar
    if (cabeza) activar(pil!); else if (pil) desactivar(pil);
    const ventana = { w: innerWidth, h: innerHeight }, piezas = estorbos(t);
    const pildora = cabeza ? { ...medir(pil!), ancla: cabeza } : null, aviso = ancla ? medir(boton) : null;
    // the place is a pure function of these inputs: when none changed since the last frame (still person, still camera) nothing is decided
    const entrada = `${ancla ? `${ancla.x},${ancla.y},${aviso!.w}x${aviso!.h}` : ""}|${pildora ? `${pildora.ancla.x},${pildora.ancla.y},${pildora.w}x${pildora.h}` : ""}|${ventana.w}x${ventana.h}|${ocupadoFirma}`;
    if (entrada !== ultimo || !decidido) { ultimo = entrada; decidido = decidir(ancla, aviso, pildora, ventana, piezas); }
    if (decidido.aviso) escribir(boton, decidido.aviso);
    if (decidido.pildora) escribir(pil!, decidido.pildora);
    sucio = false;
    requestAnimationFrame(paso);
  };
  /** Where the prompt and the pill go for these inputs (null = leave it where it is). */
  const decidir = (ancla: Punto | null, aviso: Talla | null, pildora: (Talla & { ancla: Punto }) | null, ventana: Talla, piezas: readonly Caja[]): Decidido => {
    if (ancla && aviso) {
      const s = sitioAviso({ ancla, aviso, pildora, ventana, ocupado: piezas });
      return s.modo === "barra" ? { aviso: null, pildora: null } : { aviso: s.aviso, pildora: pildora ? s.pildora ?? sitioPildora(pildora, ventana, piezas) : null };
    }
    return { aviso: null, pildora: pildora ? sitioPildora(pildora, ventana, piezas) : null };
  };

  if (typeof ResizeObserver === "function") new ResizeObserver(() => { sucio = true; }).observe(boton);
  if (typeof addEventListener === "function") addEventListener("resize", () => { sucio = true; ocupadoEn = -Infinity; });

  return {
    /** The world point the prompt hangs from (null = no place, or nothing offered). Called at the page's own pace; cheap when nothing changed. */
    poner(p: Mundo | null): void {
      if (p !== punto && !(p && punto && p.x === punto.x && p.y === punto.y && p.z === punto.z)) sucio = true;
      punto = p;
      if (!corriendo && (p || visible(o.pildora?.() ?? null)) && typeof requestAnimationFrame === "function") { corriendo = true; requestAnimationFrame(paso); } // nothing on screen: no loop
    },
    /** The words changed: measure again. */
    remedir(): void { sucio = true; },
  };
}
