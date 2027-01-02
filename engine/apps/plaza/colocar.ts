// colocar on the page (loaded lazily by main.ts the first time this person may place a piece): the «Colocar aquí» flow shared by the darts
// board and the fishing pond (and whatever comes next: add a line to `piezas` in main.ts). The page only says WHERE; the server decides
// (features/colocar.ts: who may, whether the spot is valid) and saves the world's file. Ways to say where:
//   · PC / phone: a ring on the ground follows the pointer (view.sueloBajo), click or tap confirms, Esc cancels.
//   · VR: the controller's ray hits the ground (view.manos.rayoDe), the trigger confirms, B cancels.
//   · No gesture (keyboard, screen reader): the button «Aquí, delante de mí» (or Enter) = 3 m in front of you, facing you.
//   · An agent: the verb `colocar` through the MCP bridge (the same intent; nothing of this page is needed).
// Nothing of this is fixed on the screen: the hint and its two buttons show only while placing. The flow starts from the piece's row in the
// «Features» window (funcionalidades.ts) or from «This world» in the VR menu (xr-menu.ts): `opciones()` gives one entry per piece that is on
// AND that the server says this person may place (`permiso`).
import { RANGO, capa } from "./capas.ts";
import { trackPress } from "../../packages/render/src/click.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { validarSitio, SEPARACION_MIN_M } from "../../features/colocar.ts";

type Res = { ok: true } | { ok: false; why: string };
type Sitio = { id: string; x: number; z: number };
export type PiezaColocable = {
  clave: string;
  ctl: { sitios(): Sitio[]; puedeColocar(): boolean; colocar(x: number, z: number, o?: { sitio?: string; nuevo?: boolean; rumbo?: number }): Res; colocarAqui(mira: number, o?: { sitio?: string; nuevo?: boolean }): Res; alCambiar(fn: (que: never) => void): () => void };
  /** What each sentence says, in the page's language (each one a `tx(en, es)` evaluated when shown). */
  cosa: { poner: () => string; mover: () => string; hint: () => string };
  /** A board has a face that looks at the person who places it; a pond has not. */
  conCara: boolean;
};
type Lado = "izq" | "der";
type Vista = {
  sueloBajo(x: number, y: number): { x: number; z: number } | null;
  marcaColocar?(p: { x: number; z: number; ok: boolean } | null): void;
  cam?: { yaw?: () => number };
  vr: { active: boolean; nota?(t: string): void; onAtras?(fn: () => void): void };
  manos?: { rayoDe(l: Lado): { origen: { x: number; y: number; z: number }; dir: { x: number; y: number; z: number } } | null; entrada(l: Lado): { gatillo: number } | null; vibrar(l: Lado, v?: number, ms?: number): void; ocupar?(nombre: string, fn: (l: Lado) => boolean): () => void };
};

/** The point where a ray meets the ground (y = 0), or null (it points up, or too far). Pure. */
export function rayoAlSuelo(origen: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, max = 60): { x: number; z: number } | null {
  if (dir.y >= -1e-3) return null;
  const t = -origen.y / dir.y;
  if (!(t > 0) || t > max / Math.max(1e-6, Math.hypot(dir.x, dir.y, dir.z))) return null;
  return { x: origen.x + dir.x * t, z: origen.z + dir.z * t };
}
/** The direction (degrees; 0 = a face looking towards +z) a board at (x, z) must take to face a person at (px, pz). Pure. */
export const rumboHacia = (x: number, z: number, px: number, pz: number): number => Math.round((Math.atan2(px - x, pz - z) * 180) / Math.PI * 10) / 10;
/** The page's yaw (radians; forward = (-sin, -cos)) as the «mira» the server reads (degrees; forward = (sin, cos)). Pure. */
export const miraDeYaw = (yaw: number): number => Math.round(((yaw * 180) / Math.PI + 180) * 10) / 10;

const CSS = `
#colocar-barra { position: fixed; left: 12px; bottom: 64px; z-index: 29; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; font: calc(14px * var(--escala-texto, 1))/1.3 system-ui, sans-serif; }
#colocar-barra[hidden], #colocar-barra [hidden] { display: none; }
#colocar-barra button { min-height: 40px; padding: 6px 12px; border-radius: 12px; border: 1px solid var(--n-linea); background: var(--n-sup); color: var(--n-texto); font: inherit; cursor: pointer; }
#colocar-barra button:focus-visible { outline: 3px solid var(--n-ambar); outline-offset: 2px; }
#colocar-barra .pistas { max-width: min(92vw, 360px); padding: 8px 10px; border-radius: 12px; background: var(--n-sup); color: var(--n-texto); display: grid; gap: 6px; }
#colocar-barra .pistas .fila { display: flex; gap: 6px; flex-wrap: wrap; }
`;

export function montarColocar(o: { view: Vista; piezas: readonly PiezaColocable[]; yo: () => { x: number; y?: number; z: number } | null; raiz?: HTMLElement }) {
  const { view, piezas } = o;
  const doc = document;
  const estilo = doc.createElement("style"); estilo.textContent = CSS; doc.head.append(estilo);
  const barra = doc.createElement("div"); barra.id = "colocar-barra"; barra.hidden = true;
  const pistas = doc.createElement("div"); pistas.className = "pistas"; pistas.hidden = true; pistas.setAttribute("role", "status");
  const texto = doc.createElement("span"); texto.id = "colocar-pista";
  const fila = doc.createElement("div"); fila.className = "fila";
  const aqui = doc.createElement("button"); aqui.type = "button"; aqui.id = "colocar-aqui";
  const cancelar = doc.createElement("button"); cancelar.type = "button"; cancelar.id = "colocar-cancelar";
  fila.append(aqui, cancelar); pistas.append(texto, fila); barra.append(pistas);
  (o.raiz ?? doc.body).append(barra);

  let modo: PiezaColocable | null = null;
  let ultimo: { x: number; z: number } | null = null;
  let quitarOcupado: (() => void) | null = null, reloj: ReturnType<typeof setInterval> | null = null;
  const gatilloAntes: Record<Lado, boolean> = { izq: false, der: false };

  /** Where would it go? Which site of the piece gets moved: the one it has when it has only one; a piece with none gets its first. */
  const destino = (p: PiezaColocable): { sitio?: string } => { const s = p.ctl.sitios(); return s.length ? { sitio: s[0].id } : {}; };
  const todos = (): Sitio[] => piezas.flatMap((p) => p.ctl.sitios());
  const valido = (p: PiezaColocable, x: number, z: number): boolean => {
    const mio = destino(p).sitio;
    return validarSitio(x, z, { personas: [], otros: todos().filter((s) => s.id !== mio).map((s) => ({ id: s.id, x: s.x, z: s.z })) }).ok;
  };

  function refrescar(): void {
    if (modo && !modo.ctl.puedeColocar()) return terminar(); // the piece was switched off, or the permission went away
    aqui.textContent = tx("Here, in front of me", "Aquí, delante de mí");
    cancelar.textContent = tx("Cancel", "Cancelar");
    barra.hidden = modo === null;
  }
  function activar(p: PiezaColocable): void {
    modo = p; ultimo = null;
    texto.textContent = p.cosa.hint();
    pistas.hidden = barra.hidden = false;
    if (view.vr.active) view.vr.nota?.(tx("Point the ray at the ground and press the trigger. B cancels.", "Apunta el rayo al suelo y pulsa el gatillo. B cancela."));
    if (view.manos?.ocupar && !quitarOcupado) quitarOcupado = view.manos.ocupar("colocar", () => modo !== null);
    if (!reloj) reloj = setInterval(cuadroVR, 1000 / 30); // runs hidden: headset controller input, only while placing
    aqui.focus();
  }
  function terminar(): void {
    modo = null; ultimo = null;
    view.marcaColocar?.(null);
    pistas.hidden = true;
    quitarOcupado?.(); quitarOcupado = null;
    if (reloj) { clearInterval(reloj); reloj = null; }
    gatilloAntes.izq = gatilloAntes.der = false;
    refrescar();
  }
  /** The ONE place a spot is confirmed, whatever its source. */
  function confirmar(x: number, z: number): void {
    const p = modo; if (!p) return;
    const yo = o.yo();
    const rumbo = p.conCara && yo ? rumboHacia(x, z, yo.x, yo.z) : undefined;
    const r = p.ctl.colocar(x, z, { ...destino(p), ...(rumbo !== undefined ? { rumbo } : {}) });
    if (!r.ok) { texto.textContent = r.why; return; } // the server's refusal arrives as its own announced line
    terminar();
  }
  function confirmarAqui(): void {
    const p = modo; if (!p) return;
    const yaw = view.cam?.yaw?.();
    const r = p.ctl.colocarAqui(typeof yaw === "number" ? miraDeYaw(yaw) : 0, destino(p));
    if (!r.ok) { texto.textContent = r.why; return; }
    terminar();
  }
  aqui.addEventListener("click", confirmarAqui);
  cancelar.addEventListener("click", terminar);
  barra.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); }); // Space and Enter press its buttons, they do not jump

  // PC and phone: the ring follows the pointer, a click or a tap (without dragging the camera) confirms, Esc cancels, Enter = «here»
  let abajo: ReturnType<typeof trackPress> | null = null;
  const enBarra = (t: EventTarget | null): boolean => t instanceof Node && barra.contains(t);
  const marcar = (cx: number, cy: number): { x: number; z: number } | null => {
    const p = view.sueloBajo(cx, cy);
    ultimo = p;
    if (modo) view.marcaColocar?.(p ? { x: p.x, z: p.z, ok: valido(modo, p.x, p.z) } : null);
    return p;
  };
  doc.addEventListener("pointermove", (e) => { abajo?.move(e); if (modo && !enBarra(e.target)) marcar(e.clientX, e.clientY); });
  doc.addEventListener("pointerdown", (e) => { if (modo && !enBarra(e.target)) { abajo = trackPress(e); marcar(e.clientX, e.clientY); } });
  doc.addEventListener("pointercancel", (e) => abajo?.cancel(e));
  doc.addEventListener("pointerup", (e) => {
    if (!modo || enBarra(e.target) || !abajo) { abajo = null; return; }
    const lejos = !abajo.isClick(e, 8); abajo = null;
    if (lejos) return; // it was a camera drag, not a click
    const p = marcar(e.clientX, e.clientY);
    if (p) confirmar(p.x, p.z); else texto.textContent = tx("That is the sky: click on the ground.", "Eso es el cielo: pulsa en el suelo.");
  });
  doc.addEventListener("keydown", (e) => {
    if (!modo) return;
    if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); confirmarAqui(); }
  }, true);

  capa({ id: "colocar", rango: RANGO.modo + 5, abierta: () => !!modo, cerrar: () => terminar() });

  // VR: each controller's ray meets the ground; the trigger (rising) confirms; B (view.vr.onAtras) cancels
  function cuadroVR(): void {
    if (!modo) return;
    if (!view.vr.active || !view.manos) return;
    for (const l of ["der", "izq"] as Lado[]) {
      const en = view.manos.entrada(l), ray = en ? view.manos.rayoDe(l) : null;
      const gat = !!en && en.gatillo > 0.5, sube = gat && !gatilloAntes[l]; gatilloAntes[l] = gat;
      const p = ray ? rayoAlSuelo(ray.origen, ray.dir) : null;
      if (p) { view.marcaColocar?.({ x: p.x, z: p.z, ok: valido(modo, p.x, p.z) }); ultimo = p; }
      if (sube && p) { view.manos.vibrar(l, 0.4, 40); confirmar(p.x, p.z); return; }
    }
  }
  view.vr.onAtras?.(() => { if (modo) terminar(); });

  for (const p of piezas) p.ctl.alCambiar(refrescar);
  refrescar();
  /** What this person may place now, with the words of the moment («Place…» with no site yet, «Move…» with one). */
  const opciones = (): { clave: string; texto: string; activar: () => void }[] => piezas.filter((p) => p.ctl.puedeColocar()).map((p) => ({ clave: p.clave, texto: p.ctl.sitios().length ? p.cosa.mover() : p.cosa.poner(), activar: () => activar(p) }));
  return {
    opciones,
    /** For checks and agents' pages: is the flow open, and where the ring is. */
    activo: () => modo?.clave ?? null, anillo: () => ultimo, activar: (clave: string) => { const p = piezas.find((x) => x.clave === clave); if (p && p.ctl.puedeColocar()) activar(p); }, confirmar, confirmarAqui, cancelar: terminar, separacionM: SEPARACION_MIN_M,
  };
}
