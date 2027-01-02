// M22b: the builder's fingers on a touch screen — one finger on a thing selects and drags it (a long press opens the
// inspector); a second finger turns, scales or lifts it.
import { leerDosDedos, aplicarDosDedos, type ModoDedos } from "./gesto-dos-dedos.ts";
import { sigueQuieto, LARGA_MS } from "./pulsacion-centro.ts";
import type { Donde } from "../../packages/render/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { fmt, nombreDe, redondear } from "./constructor-puro.ts";
import type { crearEnvio } from "./constructor-deshacer.ts";
import type { Builder, Cam, Vista } from "./constructor-tipos.ts";
import type { Cajon } from "./cajones.ts";

export type CtxDedo = {
  c: Pick<Builder, "objeto" | "seleccionar" | "nuevoLote">; ed: Vista["editor"]; lienzo: HTMLCanvasElement;
  cam(): Cam | undefined; abierto(): boolean; decir(t: string): void; envio: ReturnType<typeof crearEnvio>;
  /** Something is following the pointer (grab mode or the library preview). */
  ocupado(): boolean;
  /** A finger touched the view: from now on the controls are the touch ones. */
  primerToque(): void;
  /** The thing was moved by hand: the next release is not a click. */
  marcarArrastre(): void;
  soltarHilos(): void; pasoPos(): number; mostrarDonde(d: Donde): void; abrirCajon(id: Cajon): void; refrescar(): void;
};

export function montarDedo(ctx: CtxDedo): void {
  const { c, ed, lienzo, cam, abierto, decir, envio, pasoPos, mostrarDonde, abrirCajon, refrescar } = ctx;
  // ---- M22b-1: a finger on a thing — tap = select, drag = move it (the thing is the handle) ----
  // Claimed on `document` in the capture phase, before the camera (canvas, bubble), TransformControls (canvas) and the
  // joystick (window) see it. A second finger while carrying is swallowed too (the gestures of M22b-2 will use it).
  let dedo: { id: number; key: string; x0: number; y0: number; antes: Donde; desfase: { x: number; z: number } | null; movido: boolean; largo: ReturnType<typeof setTimeout> | null; abrio: boolean } | null = null;
  const quitarLargo = () => { if (dedo?.largo) { clearTimeout(dedo.largo); dedo.largo = null; } };
  document.addEventListener("pointerdown", (e) => {
    if (!abierto() || e.pointerType === "mouse" || e.target !== lienzo) return;
    if (dedo) {
      if (e.pointerId !== dedo.id) {
        e.stopPropagation();
        if (!gesto && !dedo.movido && !dedo.abrio && e.pointerType === "touch") empezarGesto(e); // lote4: a second finger while the first rests on the thing
      }
      return;
    }
    ctx.primerToque();
    if (!e.isPrimary || ctx.ocupado()) return; // grab mode and the library preview keep today's path (tap = drop)
    const key = ed.pick(e.clientX, e.clientY), antes = key ? ed.dondeEsta(key) : null;
    if (key?.startsWith("disparadores:")) return; // tap on release; a cube is not a draggable thing
    if (!key || !antes) return;
    ctx.soltarHilos();
    e.stopPropagation();
    dedo = { id: e.pointerId, key, x0: e.clientX, y0: e.clientY, antes, desfase: null, movido: false, largo: null, abrio: false };
    // M22b-2 part 2: a finger that rests 500 ms on the thing (moves inside the 12 px grace radius do not count) opens its inspector
    dedo.largo = setTimeout(() => {
      if (!dedo || dedo.movido || gesto) return;
      dedo.largo = null; dedo.abrio = true;
      c.seleccionar(dedo.key); abrirCajon("inspector");
      const o = c.objeto(dedo.key);
      decir(tx(`Inspector: ${o ? nombreDe(o) : dedo.key}.`, `Inspector: ${o ? nombreDe(o) : dedo.key}.`));
    }, LARGA_MS);
    posDedo.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { lienzo.setPointerCapture(e.pointerId); } catch { /* not capturable: window events still arrive */ }
    cam()?.bloquear?.(true);
    c.seleccionar(key);
    ed.despertar();
  }, { capture: true });
  // ---- lote4 (M22b-2): two fingers — the first stays on the thing, the second joins anywhere; turning them turns the thing
  // around its vertical axis, spreading them scales it (all three axes alike). One shared `lote`: a single Ctrl+Z.
  let gesto: { ids: [number, number]; pos: Map<number, { x: number; y: number }>; inicio: { a: { x: number; y: number }; b: { x: number; y: number } }; key: string; antes: Donde; lote: string; modo: ModoDedos | null } | null = null;
  const sobrantes = new Set<number>(); // fingers of a finished gesture: swallowed until they lift, so they never move the thing
  const posDedo = new Map<number, { x: number; y: number }>();
  function empezarGesto(e: PointerEvent): void {
    if (!dedo) return;
    const o = c.objeto(dedo.key);
    if (!o) return;
    const a = posDedo.get(dedo.id) ?? { x: dedo.x0, y: dedo.y0 }, b = { x: e.clientX, y: e.clientY };
    const inicio = { a: { ...a }, b };
    if (!leerDosDedos(inicio, inicio, null)) return; // fingers too close to tell an angle: ignore the second one
    const antes = ed.dondeEsta(dedo.key);
    if (!antes) return;
    quitarLargo();
    gesto = { ids: [dedo.id, e.pointerId], pos: new Map([[dedo.id, a], [e.pointerId, b]]), inicio, key: dedo.key, antes, lote: c.nuevoLote(), modo: null };
    envio.lote = gesto.lote; ctx.marcarArrastre();
    ed.sostener(gesto.key);
    decir(tx("Two fingers: turn them to rotate the object, spread or pinch them to scale it, slide both up or down to lift it.", "Dos dedos: gíralos para girar el objeto, sepáralos o júntalos para escalarlo, deslízalos arriba o abajo para subirlo."));
  }
  function moverGesto(): void {
    if (!gesto) return;
    const g = leerDosDedos(gesto.inicio, { a: gesto.pos.get(gesto.ids[0])!, b: gesto.pos.get(gesto.ids[1])! }, gesto.modo);
    if (!g || !g.modo) return; // inside the grace radius the fingers are only resting
    gesto.modo = g.modo; // the first dominant reading wins until the fingers lift
    const n = aplicarDosDedos(gesto.antes, g);
    ed.poner(gesto.key, n);
    envio.programar(gesto.key);
    const d = ed.dondeEsta(gesto.key);
    if (d) mostrarDonde(d);
  }
  function terminarGesto(): void {
    if (!gesto) return;
    const fue = gesto; gesto = null;
    for (const id of fue.ids) sobrantes.add(id);
    if (dedo && fue.ids.includes(dedo.id)) { try { lienzo.releasePointerCapture(dedo.id); } catch { /* gone */ } dedo = null; }
    cam()?.bloquear?.(false);
    const final = envio.terminar();
    ed.sostener(null, final ?? undefined);
    envio.lote = "";
    const d = final ?? ed.dondeEsta(fue.key);
    decir(d ? tx(`${nombreDe(c.objeto(fue.key) ?? { id: fue.key })}: rotation ${fmt(d.ry)}° · size ${fmt(d.sx)} (Ctrl+Z undoes it).`, `${nombreDe(c.objeto(fue.key) ?? { id: fue.key })}: giro ${fmt(d.ry)}° · tamaño ${fmt(d.sx)} (Ctrl+Z lo deshace).`) : tx("Done.", "Hecho."));
    refrescar();
  }
  addEventListener("pointermove", (e) => {
    if (sobrantes.has(e.pointerId)) { e.stopPropagation(); return; }
    if (e.pointerType === "touch" && dedo) posDedo.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesto || !gesto.ids.includes(e.pointerId)) return;
    e.stopPropagation();
    gesto.pos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moverGesto();
  }, { capture: true });
  const levantar = (e: PointerEvent) => {
    posDedo.delete(e.pointerId);
    if (sobrantes.delete(e.pointerId)) { e.stopPropagation(); return; }
    if (gesto?.ids.includes(e.pointerId)) { e.stopPropagation(); terminarGesto(); }
  };
  addEventListener("pointerup", levantar, { capture: true });
  addEventListener("pointercancel", levantar, { capture: true });
  addEventListener("pointermove", (e) => {
    if (!dedo || e.pointerId !== dedo.id || gesto) return;
    e.stopPropagation();
    if (!dedo.movido) {
      if (sigueQuieto(dedo.x0, dedo.y0, e.clientX, e.clientY)) return; // inside the 12 px grace radius: still a tap or a long press
      quitarLargo();
      if (dedo.abrio) return; // the inspector opened: the finger no longer drags
      const o = c.objeto(dedo.key);
      if (!o) return;
      if (o.fijado) return decir(tx("It is pinned: release it («Pin / release») before moving it.", "Está anclado: suéltalo («Anclar / soltar») antes de moverlo."));
      const p0 = ed.puntoBajo(dedo.x0, dedo.y0, dedo.key); // the ground (or thing) behind the first touch: the drag is measured there
      if (!p0) return;
      dedo.desfase = { x: dedo.antes.x - p0.x, z: dedo.antes.z - p0.z };
      dedo.movido = true;
      ed.sostener(dedo.key);
      decir(tx(`Grabbed ${nombreDe(o)}: drag it and let go to set it down.`, `Cogido ${nombreDe(o)}: arrástralo y suelta para posarlo.`));
    }
    const p = ed.puntoBajo(e.clientX, e.clientY, dedo.key);
    if (!p || !dedo.desfase) return;
    const s = pasoPos() || 0.01;
    ed.poner(dedo.key, { x: redondear(p.x + dedo.desfase.x, s), y: redondear(p.y, 0.01), z: redondear(p.z + dedo.desfase.z, s) });
    envio.programar(dedo.key);
    const d = ed.dondeEsta(dedo.key);
    if (d) mostrarDonde(d);
  }, { capture: true });
  const finDedo = (e: PointerEvent) => {
    if (!dedo || e.pointerId !== dedo.id) return;
    e.stopPropagation();
    quitarLargo();
    const fue = dedo;
    dedo = null;
    try { lienzo.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    cam()?.bloquear?.(false);
    const o = c.objeto(fue.key);
    if (fue.movido) {
      const final = envio.terminar();
      ed.sostener(null, final ?? undefined);
      const d = final ?? ed.dondeEsta(fue.key);
      decir(d ? tx(`${nombreDe(o ?? { id: fue.key })} set down: x ${fmt(d.x)} y ${fmt(d.y)} z ${fmt(d.z)}.`, `${nombreDe(o ?? { id: fue.key })} posado: x ${fmt(d.x)} y ${fmt(d.y)} z ${fmt(d.z)}.`) : tx("Set down.", "Posado."));
      refrescar();
    } else if (!fue.abrio) decir(tx(`Selected: ${o ? nombreDe(o) : fue.key}. Drag it to move it; the card's icons rotate, duplicate and delete.`, `Seleccionado: ${o ? nombreDe(o) : fue.key}. Arrástralo para moverlo; los iconos de la ficha giran, duplican y borran.`));
  };
  addEventListener("pointerup", finDedo, { capture: true });
  addEventListener("pointercancel", finDedo, { capture: true });
}
