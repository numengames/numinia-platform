// power: decides WHEN to draw and at WHAT resolution. Pure (no DOM, no three.js): testable with fake clocks.
// Decided by capability (coarse pointer, memory, save-data), never by browser name.

export type Caps = { coarsePointer: boolean; saveData: boolean; deviceMemoryGB: number; dpr: number };
export type PowerOpts = { maxFps?: number; battery?: boolean };
export type Frame = { hidden: boolean; active: boolean }; // active = something moves or the user is giving input

/** Read the capabilities of the current device (browser only; tests pass a fake `Caps`). */
export function readCaps(): Caps {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return {
    coarsePointer: typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches,
    saveData: !!nav.connection?.saveData,
    deviceMemoryGB: nav.deviceMemory ?? 8,
    dpr: devicePixelRatio || 1,
  };
}

// QA Simposio 2026-11-11: a desktop (fine pointer) is never phone-class because of navigator.deviceMemory (Brave and others report 2-4 GB to hide the real figure)
export const isMobileClass = (c: Caps): boolean => c.coarsePointer;
/** U25: the capabilities with the device class a forced profile declares (true phone, false desktop, undefined = as read). */
export function conClase(c: Caps, movil: boolean | undefined): Caps {
  if (movil === undefined) return c;
  return movil ? { ...c, coarsePointer: true } : { ...c, coarsePointer: false, deviceMemoryGB: Math.max(c.deviceMemoryGB, 8) };
}

/** N2: the person's quality choice (settings menu). `auto` = by device class, as above. */
export type Calidad = "auto" | "baja" | "media" | "alta";
/** What each explicit quality allows: pixel ratio cap, fps while something moves, fps when nothing does. */
export const CALIDADES: Record<Exclude<Calidad, "auto">, { ratio: number; fps: number; quieto: number }> = {
  baja: { ratio: 1, fps: 30, quieto: 12 },
  media: { ratio: 1.5, fps: 60, quieto: 20 },
  alta: { ratio: 2, fps: 60, quieto: 30 },
};

/**
 * B4 · DINAMICA: dynamic resolution without swinging. Copied, not invented:
 * - An auto pixel-ratio system: decide on the MEDIAN of a measuring period (5 s there), skip the first
 *   seconds after the scene shows (30 s there), two thresholds (30 / 48 fps: hysteresis), and after failing 3 times at
 *   a ratio lower the ceiling so it is not retried (NUM_TIMES_DECREASED_BEFORE_CHANGING_MAX_PIXEL_RATIO).
 * - A scene optimizer (tracker duration 2000 ms, `executeWhenReady`): one
 *   decision per period, never while the scene is not ready. `Misc/performanceMonitor.ts`: a rolling window.
 * Ours measures the CPU cost of a draw (`cpuMs`), so a frame that compiled a shader or resized the canvas is not a
 * sample at all (`paron`), and loading is not measured (`setCargando`).
 */
const VENTANA_MS = 2000;            // one decision per 2 s of frames (tracker duration)
const MIN_MUESTRAS = 8;             // fewer clean frames in a window = no decision
const ALTO = 0.7, BAJO = 0.35;      // median above 70 % of the budget = slow; below 35 % = room (in between: stay)
const VENTANAS_BAJAR = 2;           // 4 s of slowness to go down
const VENTANAS_SUBIR = 3;           // 6 s of room to go up
const MIN_ENTRE_CAMBIOS_MS = 5000;  // never two changes within 5 s (each one is a resize: 0.1-0.4 s of main thread)
const ASENTAR_MS = 3000;            // after loading ends, wait 3 s before measuring (late compiles, GC)
const FALLOS_TECHO = 2;             // dropping from the same scale twice: do not climb back to it
const PASO = 0.85;                  // one step of scale
const SUBIDA_FALLIDA_MS = 20000;    // dropping within 20 s of a climb: that climb failed; the next waits ×2 (to ×8)
// The CPU cost says nothing about a saturated GPU: the real time between draws does. Judged as a ratio to the interval the
// cap asked for on that draw (60 fps at most), and only on draws `shouldDraw` granted while something moves.
const TIRON = 1.5, FLUIDO = 1.2;    // median ratio above = stutter; at or below = on time (in between: stay)
const PRUEBAS_TIRON = 2;            // drops for stutter that did not help before giving up until quality/battery change
const medianaDe = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];

// A desktop on «auto» draws up to the display's own rate, to 120 (a 144 Hz screen gets ~120, a 75 Hz one 75), but dynamic
// resolution still judges cost against 60 fps: pixels are never given up to chase frames above 60.
export const ESCRITORIO_AUTO_FPS = 120;
export const PRESUPUESTO_BASE_FPS = 60;

export type PowerPolicy = ReturnType<typeof createPower>;

export function createPower(caps: Caps, opts: PowerOpts = {}) {
  const mobile = isMobileClass(caps);
  let battery = !!opts.battery || caps.saveData;
  let userMaxFps = opts.maxFps ?? 0; // 0 = default for the device class
  let scale = 1; // dynamic resolution factor, 0.5..1
  let calidad: Calidad = "auto"; // N2: the person's quality choice
  let resolucion = 1; // N2: the person's share of the quality's pixel ratio, 0.25..1
  let nextDraw = -Infinity; // the time (ms) of the next draw the cap allows
  let emaCost = 0, draws = 0, skipped = 0;
  // B4: dynamic resolution that does not swing. State of the measuring window and of the hysteresis.
  let muestras: number[] = [], ventanaMs = 0;   // costs of the current window (clean frames only) and its frame time
  let lentas = 0, holgadas = 0;                 // consecutive slow / roomy windows
  let desdeCambioMs = Infinity;                 // frame time since the last scale change
  let cargando = false, asentarMs = 0;          // loading now; settle time still to wait after it ends
  let enXR = false;                             // E1: an XR session is presenting — the headset owns the image size, nothing is decided here
  let paronPendiente = 0;                       // next N reports are stalls (shader compiled, resize): not measured
  let techo = 1;                                // highest scale allowed (lowered when one level keeps failing)
  const bajadasDesde = new Map<number, number>(); // times we had to drop FROM each scale
  let cambios = 0, ignorados = 0;
  let medianaAlBajar = NaN;                     // the median that made us drop: the next drop needs proof the last one helped
  let pedidoMs = 0, pedidoAntesMs = 0;          // interval asked for the granted draw (0 = idle, or not granted here) and the one before
  let ritmos: number[] = [], tirones = 0, fluidas = 0; // real / asked interval in this window; consecutive stutter / on-time windows
  let prueba: { desde: number; ritmo: number; techo: number } | null = null; // a drop for stutter, waiting to prove it helped
  let porTiron = false, sinEfecto = false, pruebasFallidas = 0; // scale is down for stutter; dropping did not help
  let desdeSubidaMs = Infinity, subidasFallidas = 0; // a drop soon after a climb = the climb failed: wait longer next time
  const reiniciarVentana = () => { muestras = []; ritmos = []; ventanaMs = 0; };
  const reiniciarTodo = () => { reiniciarVentana(); lentas = 0; holgadas = 0; tirones = 0; fluidas = 0; };
  const olvidarTirones = () => { prueba = null; porTiron = false; sinEfecto = false; pruebasFallidas = 0; };
  /** A change: restart the measurement at the new resolution (the next frame pays the resize: not measured). */
  const cambio = (): true => { cambios++; desdeCambioMs = 0; reiniciarTodo(); paronPendiente = Math.max(paronPendiente, 2); return true; };

  const q = () => (calidad === "auto" ? null : CALIDADES[calidad]);
  const maxFps = () => (battery ? Math.min(userMaxFps || 24, 24) : userMaxFps || q()?.fps || (mobile ? 30 : ESCRITORIO_AUTO_FPS));
  const idleFps = () => (battery ? 8 : q()?.quieto ?? (mobile ? 12 : 30));
  const pixelRatioCap = () => (battery ? 1 : q()?.ratio ?? (mobile ? 1.25 : 2));

  return {
    mobile,
    get battery() { return battery; },
    setBattery(on: boolean) { battery = on; olvidarTirones(); reiniciarTodo(); },
    setMaxFps(n: number) { userMaxFps = n; },
    get scale() { return scale; },
    get calidad(): Calidad { return calidad; },
    /** N2: quality choice; anything unknown = auto. Call view.applyPixelRatio() after. */
    setCalidad(c: Calidad) { calidad = c === "baja" || c === "media" || c === "alta" ? c : "auto"; techo = 1; bajadasDesde.clear(); subidasFallidas = 0; medianaAlBajar = NaN; olvidarTirones(); reiniciarTodo(); },
    get resolucion() { return resolucion; },
    /** N2: share of the pixel ratio the person wants (0.25..1; 1 = all the quality allows). Call view.applyPixelRatio() after. */
    setResolucion(f: number) { resolucion = Number.isFinite(f) ? Math.min(1, Math.max(0.25, f)) : 1; },
    /** The fps we aim at right now. */
    targetFps(active: boolean): number { return active ? maxFps() : Math.min(idleFps(), maxFps()); },
    /** Pixel ratio to give the renderer: device ratio, capped by class or quality, shrunk by dynamic resolution and the person's share. */
    pixelRatio(): number { return Math.max(0.5, Math.min(caps.dpr, pixelRatioCap()) * scale * resolucion); },
    /** Should this display-loop callback draw? Call once per callback with the clock in ms. */
    shouldDraw(now: number, f: Frame): boolean {
      if (f.hidden) { pedidoMs = pedidoAntesMs = 0; skipped++; return false; }
      // A cap is an AVERAGE rate, so it is kept as a deadline that moves by one interval per draw (the remainder of a
      // late callback is carried), not as «time since the last draw». The old rule (now - lastDraw >= interval)
      // rounded every frame UP to a whole number of display callbacks: capped at 60 on a 75 Hz display it drew at 37.5
      // fps (every 2nd callback), at 90 Hz 45, at 144 Hz 48, at 165 Hz 55 (measured in QA round 3, lane B).
      const interval = 1000 / this.targetFps(f.active);
      // 1.5 ms tolerance: display callbacks jitter around the ideal time
      if (now < nextDraw - 1.5) { skipped++; return false; }
      // the deadline moves one interval; after a stall (or when the interval just got shorter) it restarts from now so there is no burst of catch-up draws
      nextDraw = now - nextDraw > interval || nextDraw - now > interval ? now + interval : nextDraw + interval;
      // the longer of this interval and the last: the first draw after resting spans the rest, not a stutter
      const pedido = f.active ? Math.max(interval, 1000 / PRESUPUESTO_BASE_FPS) : 0;
      pedidoMs = pedido && pedidoAntesMs ? Math.max(pedido, pedidoAntesMs) : 0;
      pedidoAntesMs = pedido || interval;
      draws++;
      return true;
    },
    /**
     * B4: this draw was a stall that says nothing about the device's steady load — a shader program was compiled
     * (three compiles on the first draw of a material, blocking: 0.3-1.7 s), or the canvas was resized. The next
     * `n` reports are not measured. The view calls it; nobody else needs to.
     */
    paron(n = 1): void { paronPendiente = Math.max(paronPendiente, n); },
    /** B4: models are downloading/being placed. Nothing is measured while loading, nor for `ASENTAR_MS` after. */
    setCargando(on: boolean): void {
      if (on === cargando) return;
      cargando = on;
      if (on) { reiniciarTodo(); prueba = null; } else asentarMs = ASENTAR_MS; // another scene: nothing to compare with
    },
    get cargando() { return cargando; },
    /**
     * Report how long a draw took on the CPU side (ms) and the frame interval (ms). Returns true when the scale
     * changed (caller re-applies pixelRatio()). B4 — adapted from known auto pixel-ratio and scene-optimizer techniques
     * `SceneOptimizer` (see the header of DINAMICA below): decide on the MEDIAN of a 2 s window of clean frames
     * (an isolated spike cannot move a median), lower only after 2 slow windows in a row and raise only after 3
     * roomy ones (hysteresis: 70 % / 35 % of the budget), at least 5 s between changes, nothing measured while
     * loading or for 3 s after, frames with a compile or a resize ignored, and a level that failed twice is not
     * tried again. With a cheap CPU but draws arriving late (GPU-bound) it lowers too, and takes the step back if the
     * interval did not improve.
     *
     * E1: with `xr` true (an XR session is presenting) nothing is measured and it never returns true. The canvas is
     * not what the headset shows, so its pixel ratio buys nothing there, and resizing it mid-session costs frames
     * (measured on a Quest 3S, 2026-11-25: two resizes inside a 14 s stall, no gain). Leaving XR starts a clean
     * measure after `ASENTAR_MS`.
     */
    reportCost(costMs: number, frameDtMs: number, xr = false): boolean {
      emaCost = emaCost ? emaCost * 0.9 + costMs * 0.1 : costMs; // kept for stats (the pulse and the ficha read it)
      const pedido = pedidoMs; pedidoMs = 0;
      if (xr) { if (!enXR) { enXR = true; reiniciarTodo(); } ignorados++; return false; }
      if (enXR) { enXR = false; reiniciarTodo(); asentarMs = ASENTAR_MS; }
      desdeCambioMs += frameDtMs; desdeSubidaMs += frameDtMs;
      if (paronPendiente > 0) { paronPendiente--; ignorados++; return false; }
      if (cargando) { ignorados++; return false; }
      if (asentarMs > 0) { asentarMs -= frameDtMs; ignorados++; return false; }
      muestras.push(costMs); ventanaMs += frameDtMs;
      if (pedido && frameDtMs > 0) ritmos.push(frameDtMs / pedido); // 0 = first draw after a pause or a hidden tab
      if (ventanaMs < VENTANA_MS) return false;
      const n = muestras.length;
      const mediana = n >= MIN_MUESTRAS ? [...muestras].sort((a, b) => a - b)[n >> 1] : NaN;
      const ritmo = ritmos.length >= MIN_MUESTRAS ? medianaDe(ritmos) : NaN; // NaN = no evidence either way
      reiniciarVentana();
      if (!Number.isFinite(mediana)) return false; // too few clean frames to say anything
      const budget = 1000 / Math.min(maxFps(), PRESUPUESTO_BASE_FPS);
      fluidas = ritmo <= FLUIDO ? fluidas + 1 : 0;
      if (fluidas >= VENTANAS_SUBIR) sinEfecto = false; // a new episode may be tried again
      tirones = ritmo > TIRON ? tirones + 1 : 0;
      if (mediana > budget * ALTO) { lentas++; holgadas = 0; tirones = 0; }
      // room to climb: a cheap CPU and draws on time; a drop made for stutter needs the evidence, not just the CPU
      else if (mediana < budget * BAJO && (ritmo <= FLUIDO || (!porTiron && !(ritmo > FLUIDO)))) { holgadas++; lentas = 0; }
      else { lentas = 0; holgadas = 0; }
      if (desdeCambioMs < MIN_ENTRE_CAMBIOS_MS) return false;
      if (prueba && !lentas) {
        if (Number.isNaN(ritmo)) return false; // resting: judge it when something moves again
        const p = prueba; prueba = null;
        if (ritmo > p.ritmo * 0.9) { // fewer pixels did not bring the draws closer: give them back
          scale = p.desde; techo = p.techo; porTiron = scale < 1; sinEfecto = true; pruebasFallidas++;
          bajadasDesde.set(scale, (bajadasDesde.get(scale) ?? 1) - 1);
          return cambio();
        }
      }
      const porRitmo = tirones >= VENTANAS_BAJAR && !sinEfecto && pruebasFallidas < PRUEBAS_TIRON;
      if ((lentas >= VENTANAS_BAJAR || porRitmo) && scale > 0.5) {
        // the previous drop did not lower the cost: resolution is not what is slow (the CPU is) — dropping more only blurs
        if (!porRitmo && mediana > medianaAlBajar * 0.9) { lentas = 0; return false; }
        prueba = porRitmo ? { desde: scale, ritmo, techo } : null;
        porTiron ||= porRitmo;
        const k = bajadasDesde.get(scale) ?? 0;
        bajadasDesde.set(scale, k + 1);
        if (k + 1 >= FALLOS_TECHO) techo = Math.min(techo, +(scale * PASO).toFixed(3)); // stop retrying it
        if (desdeSubidaMs < SUBIDA_FALLIDA_MS) subidasFallidas++;
        if (!porRitmo) medianaAlBajar = mediana;
        scale = Math.max(0.5, +(scale * PASO).toFixed(3));
        return cambio();
      }
      if (holgadas >= VENTANAS_SUBIR * 2 ** Math.min(subidasFallidas, 3) && scale < techo) {
        scale = Math.min(techo, +(scale / PASO).toFixed(3));
        if (scale > 0.995) scale = Math.min(1, techo); // 0.522 / 0.85^4 = 0.999: snap to the device's own ratio
        if (scale >= 1) porTiron = false;
        medianaAlBajar = NaN; desdeSubidaMs = 0;
        return cambio();
      }
      return false;
    },
    get stats() { return { draws, skipped, scale, cambios, ignorados, techo, cargando, emaCostMs: Math.round(emaCost * 100) / 100, targetFps: maxFps(), mobile, battery, calidad, resolucion }; },
  };
}

/** Cost-per-frame gate for device tier D (checked headless by e2e): numbers come from limits.json. */
export type FrameCost = { calls: number; triangles: number; cpuMs: number };
export function checkCost(c: FrameCost, max: { calls: number; triangles: number }): string[] {
  const out: string[] = [];
  if (c.calls > max.calls) out.push(`draw calls ${c.calls} > ${max.calls}: instance repeated meshes or merge geometries`);
  if (c.triangles > max.triangles) out.push(`triangles ${c.triangles} > ${max.triangles}: use lower-detail meshes (LOD) for this tier`);
  return out;
}
