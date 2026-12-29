/**
 * The section heads' hologram renderer, one for every section
 * (chrome/HoloComunidad.astro). A section gives a `Figure` — plain 3D data:
 * point clouds, strokes, spheres, ring stacks — and this module projects it in
 * perspective onto a canvas, with the same light, entry, rest sway, pointer turn,
 * reduced-motion still frame and visibility pause for all of them.
 *
 * Pure parts (`project`, `fitFigure`, `envelope`, `figureBounds`, `readableColor`…) are
 * exported for tests; `mountHolo` wires one host element.
 */

export interface P3 {
  x: number;
  y: number;
  z: number;
}

/** A line through 3D points, drawn each frame from the current view. */
export interface Stroke {
  pts: readonly P3[];
  /** `line`: the contour colour; `light`: the highlight colour. */
  tone?: 'line' | 'light';
  /** Close the path back to its first point. */
  closed?: boolean;
  /** Opacity, 0–1 (default 0.9 for line, 0.85 for light). */
  alpha?: number;
  /** Width in units of the drawing (default 1.1 for line, 0.8 for light). */
  width?: number;
  /** Draw the half behind the part's anchor dim and without glow (a globe's far meridians). */
  fade?: boolean;
}

/** One solid of a figure; parts are drawn back to front by their anchor's depth. */
export interface Part {
  anchor: P3;
  /** The cloud, in the contour colour. */
  points: readonly P3[];
  /** A cloud in the highlight colour (what the figure points at: a date). */
  glow?: readonly P3[];
  strokes?: readonly Stroke[];
  /** Spheres: their contour is the exact projected circle. */
  spheres?: readonly { c: P3; r: number }[];
  /** Stacks of horizontal rings (a bust): the contour is each ring's left and right extreme. */
  busts?: readonly (readonly (readonly P3[])[])[];
}

export interface Figure {
  parts: readonly Part[];
  /** One turn about the figure's own vertical axis every `spinMs` (none when absent). */
  spinMs?: number;
  /** The spin axis' lean (radians, about z), applied after the spin: a planet's obliquity. */
  tilt?: number;
  /** The spin angle shown when motion is reduced. */
  stillSpin?: number;
  /** Rest sway amplitude (radians of yaw). */
  sway?: number;
  /** The yaw of the still frame (reduced motion). */
  stillYaw?: number;
  /** The rest pitch (radians, positive looks a little from above). */
  pitch?: number;
}

const TAU = Math.PI * 2;
/** Camera distance from the figure's centre, in model units. */
export const CAMERA = 3.4;
/** The widest turn a figure can take (rest + pointer), radians. */
export const MAX_YAW = 0.46;
export const MAX_PITCH = 0.2;

export function fibonacciSphere(c: P3, r: number, n: number): P3[] {
  const out: P3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i += 1) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const rr = Math.sqrt(1 - y * y);
    const t = golden * i;
    out.push({ x: c.x + Math.cos(t) * rr * r, y: c.y + y * r, z: c.z + Math.sin(t) * rr * r });
  }
  return out;
}

/** Points evenly along a segment, both ends included. */
export function along(a: P3, b: P3, n: number): P3[] {
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : i / (n - 1);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  });
}

/** The figure's own spin and lean (model space), before the view turns it. */
export function spinPoint(p: P3, angle: number, tilt: number): P3 {
  if (angle === 0 && tilt === 0) return p;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const x1 = p.x * ca + p.z * sa;
  const z1 = -p.x * sa + p.z * ca;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  return { x: x1 * ct - p.y * st, y: x1 * st + p.y * ct, z: z1 };
}

export interface View {
  yaw: number;
  pitch: number;
  scale: number;
  cx: number;
  cy: number;
}
export interface Q {
  x: number;
  y: number;
  /** Perspective factor (bigger = nearer). */
  k: number;
  /** Depth after the turn (bigger = nearer). */
  z: number;
}

export function project(p: P3, v: View): Q {
  const cy = Math.cos(v.yaw);
  const sy = Math.sin(v.yaw);
  const x1 = p.x * cy + p.z * sy;
  const z1 = -p.x * sy + p.z * cy;
  const cp = Math.cos(v.pitch);
  const sp = Math.sin(v.pitch);
  const y2 = p.y * cp - z1 * sp;
  const z2 = p.y * sp + z1 * cp;
  const k = CAMERA / (CAMERA - z2);
  return { x: v.cx + x1 * k * v.scale, y: v.cy + y2 * k * v.scale, k, z: z2 };
}

/** Every point of a part that is drawn (clouds, strokes, rings). */
export function partPoints(part: Part): P3[] {
  return [
    ...part.points,
    ...(part.glow ?? []),
    ...(part.strokes ?? []).flatMap((s) => s.pts),
    ...(part.busts ?? []).flatMap((b) => b.flat()),
  ];
}

/**
 * The figure's body: its volumes (point clouds, busts; spheres are added by the
 * extent). Strokes and glow points are accents — an axis stub, a calendar's rings —
 * thin lines the eye does not read as the figure's size.
 */
export function bodyPoints(part: Part): P3[] {
  return [...part.points, ...(part.busts ?? []).flatMap((b) => b.flat())];
}

/** The figure's vertical extent in model space (the light sweep runs through it). */
export function figureBounds(figure: Figure): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const part of figure.parts) {
    for (const p of partPoints(part)) {
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    for (const s of part.spheres ?? []) {
      minY = Math.min(minY, s.c.y - s.r);
      maxY = Math.max(maxY, s.c.y + s.r);
    }
  }
  return { minY, maxY };
}

/** A projected extent, in units of the drawing at scale 1, centred on the view's origin. */
export interface Extent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** The yaw the figure enters from (it turns into place). */
export const ENTRY_YAW = -0.35;
/** The pointer's widest turn and tilt (the pointer at the box edge). */
export const POINTER_YAW = MAX_YAW - 0.12;
export const POINTER_PITCH = MAX_PITCH - 0.05;
/** The turn a keyboard focus gives. */
export const FOCUS_YAW = 0.22;
const DEFAULT_SWAY = 0.16;
const DEFAULT_STILL_YAW = 0.26;
const DEFAULT_PITCH = 0.06;

/**
 * The yaw and pitch ranges the view can reach for this figure: the entry, the pointer,
 * the focus, the sway and the still frame (the damping only moves between targets, so
 * it never leaves their range), within the clamps.
 */
export function reach(figure: Figure): { yaw: [number, number]; pitch: [number, number] } {
  const rp = figure.pitch ?? DEFAULT_PITCH;
  const y = Math.max(
    POINTER_YAW,
    Math.abs(ENTRY_YAW),
    FOCUS_YAW,
    figure.sway ?? DEFAULT_SWAY,
    Math.abs(figure.stillYaw ?? DEFAULT_STILL_YAW),
  );
  const lo = Math.min(rp, -POINTER_PITCH + rp * 0.5);
  const hi = Math.max(rp, POINTER_PITCH + rp * 0.5);
  return {
    yaw: [-Math.min(y, MAX_YAW), Math.min(y, MAX_YAW)],
    pitch: [Math.max(-MAX_PITCH, lo), Math.min(MAX_PITCH, hi)],
  };
}

const steps = ([a, b]: [number, number], n: number): number[] =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const spinsOf = (figure: Figure): number[] =>
  figure.spinMs ? Array.from({ length: 24 }, (_, i) => (i / 24) * TAU) : [0];
const grow = (e: Extent, p: Extent): void => {
  e.minX = Math.min(e.minX, p.minX);
  e.maxX = Math.max(e.maxX, p.maxX);
  e.minY = Math.min(e.minY, p.minY);
  e.maxY = Math.max(e.maxY, p.maxY);
};
const emptyExtent = (): Extent => ({
  minX: Infinity,
  maxX: -Infinity,
  minY: Infinity,
  maxY: -Infinity,
});

/**
 * The figure's geometric extent (points, strokes, rings and each sphere's exact
 * circle) seen at one pose. Motes, the sweep line and the glow are NOT measured:
 * they are drawing, not shape; the glow is a pixel margin (`haloMargin`) and the
 * motes and sweep are kept inside the fitted box by the renderer.
 */
export function poseExtent(
  figure: Figure,
  yaw: number,
  pitch: number,
  spin: number,
  body = false,
): Extent {
  const tilt = figure.tilt ?? 0;
  const v = { yaw, pitch, scale: 1, cx: 0, cy: 0 };
  const e: Extent = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const part of figure.parts) {
    for (const p of body ? bodyPoints(part) : partPoints(part)) {
      const q = project(spinPoint(p, spin, tilt), v);
      e.minX = Math.min(e.minX, q.x);
      e.maxX = Math.max(e.maxX, q.x);
      e.minY = Math.min(e.minY, q.y);
      e.maxY = Math.max(e.maxY, q.y);
    }
    for (const s of part.spheres ?? []) {
      const q = project(spinPoint(s.c, spin, tilt), v);
      const r = s.r * q.k;
      e.minX = Math.min(e.minX, q.x - r);
      e.maxX = Math.max(e.maxX, q.x + r);
      e.minY = Math.min(e.minY, q.y - r);
      e.maxY = Math.max(e.maxY, q.y + r);
    }
  }
  return e;
}

const envelopes = new WeakMap<Figure, Extent>();

/** The union of every pose the figure can reach (`reach`; a spinning figure: a full turn). */
export function envelope(figure: Figure): Extent {
  const known = envelopes.get(figure);
  if (known) return known;
  const r = reach(figure);
  const e = emptyExtent();
  for (const yaw of steps(r.yaw, 12))
    for (const pitch of steps(r.pitch, 6))
      for (const spin of spinsOf(figure)) grow(e, poseExtent(figure, yaw, pitch, spin));
  envelopes.set(figure, e);
  return e;
}

const diameterOf = (e: Extent): number => Math.max(e.maxX - e.minX, e.maxY - e.minY);
const bodyDiameter = (figure: Figure, yaw: number, pitch: number, spin: number): number =>
  diameterOf(poseExtent(figure, yaw, pitch, spin, true));

/**
 * The apparent diameter at rest (model units) — the larger side of the body's
 * silhouette (`bodyPoints`: the volumes, not the thin accents): a globe's diameter
 * without its axis stubs, a row of people's width, a pad without its rings. What the sizes are
 * matched on. In motion it is the mean over the idle sway as it is seen (yaw =
 * sway·sin t, t even over one cycle; a spinning figure: over a full turn); still
 * (reduced motion) it is the still frame's.
 */
export function restDiameter(figure: Figure, still = false): number {
  const rp = figure.pitch ?? DEFAULT_PITCH;
  if (still)
    return bodyDiameter(figure, figure.stillYaw ?? DEFAULT_STILL_YAW, rp, figure.stillSpin ?? 0);
  const sway = figure.sway ?? DEFAULT_SWAY;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < 16; i += 1)
    for (const spin of spinsOf(figure)) {
      sum += bodyDiameter(figure, sway * Math.sin((i / 16) * TAU), rp, spin);
      n += 1;
    }
  return sum / n;
}

/**
 * The one reference every hologram is sized to: its apparent diameter at rest is this
 * fraction of the box's smaller side (the head's sphere fills that same box). It is
 * the largest Communities reaches without being cut when it turns to the pointer
 * (0.7935 still, 0.808 swaying: its width at a full turn is what limits it), so
 * Communities, Encounters and Worlds show the same diameter. A figure that cannot
 * reach it inside its safe fit stays smaller (never cut).
 */
export const REST_DIAMETER = 0.79;

/** The drawing's unit (line widths, dot sizes, glow) for a w×h box. */
export const drawUnit = (w: number, h: number): number => Math.max(0.6, Math.min(w, h) / 120);

/**
 * Pixels kept clear between the figure's geometry and the box edge: the glow
 * (shadowBlur 4 units: it fades out within that), the widest dot's half size and
 * 1.5 px of air. The same in day and night, so the size never changes with the mode.
 */
export const haloMargin = (w: number, h: number): number => drawUnit(w, h) * (4 + 1) + 1.5;

export interface Fit {
  /** Model → px scale: one number for the whole box, fixed while the figure turns. */
  scale: number;
  /** The view's centre in the box (px): the envelope's centre lands on the box centre. */
  cx: number;
  cy: number;
  /** The safe rectangle (box minus `haloMargin`): nothing of the figure is drawn outside it. */
  safe: { x0: number; y0: number; x1: number; y1: number };
}

/**
 * The fit of a figure in a w×h box: one scale, fixed while it turns (no pulsing).
 * It is the reference (`REST_DIAMETER` of the box) over the figure's apparent
 * diameter at rest (in motion, or still with reduced motion: one scale per mode), lowered if needed so every reachable pose stays inside the safe
 * rectangle — a cut is never traded for size. The reachable envelope is centred.
 */
export function fitFigure(
  figure: Figure,
  w: number,
  h: number,
  still = false,
  diameter = REST_DIAMETER,
): Fit {
  const m = haloMargin(w, h);
  const env = envelope(figure);
  const ew = Math.max(env.maxX - env.minX, 1e-6);
  const eh = Math.max(env.maxY - env.minY, 1e-6);
  const safeScale = Math.min((w - 2 * m) / ew, (h - 2 * m) / eh);
  const scale = Math.min(
    safeScale,
    (diameter * Math.min(w, h)) / Math.max(restDiameter(figure, still), 1e-6),
  );
  return {
    scale,
    cx: w / 2 - ((env.minX + env.maxX) / 2) * scale,
    cy: h / 2 - ((env.minY + env.maxY) / 2) * scale,
    safe: { x0: m, y0: m, x1: w - m, y1: h - m },
  };
}

/** The fitted scale (`fitFigure`). */
export function fitScale(figure: Figure, w: number, h: number): number {
  return fitFigure(figure, w, h).scale;
}

export type RGB = [number, number, number];
export function parseRgb(css: string): RGB | null {
  const m = css.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  const hex = css.trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as RGB;
}

/**
 * The house's warm brown ink (`--estructura`): the renderer's only fallback colour,
 * used if the page's own colour cannot be read. No fixed blue anywhere: the colours
 * are the page's (CSS); this is the token's day value, for before any is read.
 */
const INK_TOKEN = '--estructura';
const INK_DAY: RGB = [122, 81, 0];
export function lum([r, g, b]: RGB): number {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
}
export function contrast(a: RGB, b: RGB): number {
  const la = lum(a);
  const lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** Push `fg` towards black (light background) or white (dark one) until it reaches `ratio` against `bg`. */
export function readableColor(fg: RGB, bg: RGB, ratio = 3): RGB {
  const towards: RGB = lum(bg) > 0.4 ? [0, 0, 0] : [255, 255, 255];
  let out = fg;
  for (let t = 0; t <= 1 && contrast(out, bg) < ratio; t += 0.05) {
    out = fg.map((v, i) => Math.round(v + ((towards[i] ?? 0) - v) * t)) as RGB;
  }
  return out;
}

/* ------------------------------------------------------------------------ */

interface Mote {
  p: P3;
  speed: number;
  phase: number;
}

const ENTER_MS = 1100;
const SWAY_MS = 14000;
const SWEEP_EVERY_MS = 7000;
const SWEEP_MS = 1800;
/** Motes breathe slowly (no flicker): one cycle every few seconds. */
const MOTE_BREATH_MS = 4200;

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

export function mountHolo(host: HTMLElement, figure: Figure): void {
  if (host.dataset['holoListo'] !== undefined) return;
  host.dataset['holoListo'] = '';
  const canvas = host.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;

  const { minY, maxY } = figureBounds(figure);
  const tilt = figure.tilt ?? 0;
  // A seeded scatter for the entry (stable between frames).
  let seed = 7;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Each point gathers from another point of the same cloud (a shuffle of itself): the path
  // between two points of the figure stays inside the figure's fitted box, so the entry never
  // reaches the box edge. Stored as an offset from the point.
  const scatterOf = (pts: readonly P3[]): P3[] =>
    pts.map((p) => {
      const q = pts[Math.floor(rand() * pts.length)] ?? p;
      return { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z };
    });
  const scatter = figure.parts.map((part) => ({
    points: scatterOf(part.points),
    glow: scatterOf(part.glow ?? []),
  }));
  const motes: Mote[] = Array.from({ length: 30 }, () => ({
    p: { x: (rand() - 0.5) * 2.2, y: minY + rand() * (maxY - minY), z: (rand() - 0.5) * 1.2 },
    speed: 0.025 + rand() * 0.04,
    phase: rand() * TAU,
  }));

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0;
  let h = 0;
  let dpr = 1;
  let scale = 1;
  let fit: Fit = { scale: 1, cx: 0, cy: 0, safe: { x0: 0, y0: 0, x1: 0, y1: 0 } };
  let line: RGB = INK_DAY;
  let light: RGB = INK_DAY;
  let night = true;

  const readColours = (): void => {
    const ownBg = host.closest<HTMLElement>('.cab-seccion') ?? document.body;
    let bg = parseRgb(getComputedStyle(ownBg).backgroundColor);
    if (!bg || /rgba\([^)]*,\s*0\)/.test(getComputedStyle(ownBg).backgroundColor)) {
      bg = parseRgb(getComputedStyle(document.body).backgroundColor) ?? [12, 16, 20];
    }
    night = lum(bg) < 0.4;
    const ink = parseRgb(getComputedStyle(host).getPropertyValue(INK_TOKEN)) ?? INK_DAY;
    const turq = parseRgb(getComputedStyle(host).color) ?? ink;
    const link = parseRgb(getComputedStyle(host.parentElement ?? host).color) ?? turq;
    line = readableColor(turq, bg, 3);
    light = night ? readableColor(link, bg, 7) : readableColor(link, bg, 4.5);
  };
  const resize = (): void => {
    const box = host.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    w = Math.max(1, box.width);
    h = Math.max(1, box.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    fit = fitFigure(figure, w, h, reduce.matches);
    scale = fit.scale;
    // Resizing cleared the canvas: the still frame must be painted again.
    stillKey = '';
  };

  // Pointer / focus target, damped.
  let targetYaw = 0;
  let targetPitch = 0;
  let yaw = document.documentElement.dataset['introSeen'] === undefined ? ENTRY_YAW : 0;
  let pitch = figure.pitch ?? DEFAULT_PITCH;
  let engaged = false;
  const trigger = host.closest<HTMLElement>('a, button') ?? host;
  trigger.addEventListener('pointermove', (event) => {
    const box = host.getBoundingClientRect();
    if (box.width < 2) return;
    const nx = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1));
    targetYaw = nx * POINTER_YAW;
    targetPitch = -ny * POINTER_PITCH;
    engaged = true;
    wake();
  });
  trigger.addEventListener('pointerleave', () => {
    engaged = false;
    wake();
  });
  trigger.addEventListener('focus', () => {
    sweepAt = performance.now();
    targetYaw = FOCUS_YAW;
    engaged = true;
    wake();
  });
  trigger.addEventListener('blur', () => {
    engaged = false;
    wake();
  });

  // Coming from another screen of the site the figure is already formed: gathering it on every change flickers.
  let born =
    document.documentElement.dataset['introSeen'] === undefined ? -1 : performance.now() - ENTER_MS;
  let sweepAt = -1;
  let last = 0;
  let raf = 0;
  let visible = false;
  /**
   * The still frame (reduced motion) is a pure function of these inputs; it is painted
   * once per set of inputs, never again for the same ones. Why: repainting identical
   * inputs can still change pixels (the browser may move a canvas that was read back
   * from GPU to CPU raster between paints), which reads as movement.
   */
  let stillKey = '';

  const rgba = (c: RGB, a: number): string =>
    `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

  const draw = (now: number, still: boolean): void => {
    if (w < 2 || h < 2) return;
    if (still) {
      const key = [w, h, dpr, line, light, night].join('|');
      if (key === stillKey) return;
      stillKey = key;
    } else stillKey = '';
    if (born < 0) born = now;
    const dt = Math.min(64, last ? now - last : 16);
    last = now;
    const enter = still ? 1 : easeOut(Math.min(1, (now - born) / ENTER_MS));
    const sway = figure.sway ?? 0.16;
    const restPitch = figure.pitch ?? 0.06;
    const rest = still
      ? (figure.stillYaw ?? 0.26)
      : sway * Math.sin(((now - born) / SWAY_MS) * TAU) * enter;
    const goalYaw = engaged && !still ? targetYaw : rest + (1 - enter) * ENTRY_YAW;
    const goalPitch = engaged && !still ? targetPitch + restPitch * 0.5 : restPitch;
    const damp = still ? 1 : 1 - Math.exp(-dt / 260);
    // Still: exactly the goal (no damping arithmetic), so the frame depends on the inputs only.
    yaw = still ? goalYaw : yaw + (goalYaw - yaw) * damp;
    pitch = still ? goalPitch : pitch + (goalPitch - pitch) * damp;
    yaw = Math.max(-MAX_YAW, Math.min(MAX_YAW, yaw));
    pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));
    const spin = figure.spinMs
      ? still
        ? (figure.stillSpin ?? 0)
        : (((now - born) / figure.spinMs) % 1) * TAU + (figure.stillSpin ?? 0)
      : 0;
    const model = (p: P3): P3 => spinPoint(p, spin, tilt);

    const v: View = { yaw, pitch, scale, cx: fit.cx, cy: fit.cy };
    const at = (p: P3): Q => project(model(p), v);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = night ? 'lighter' : 'source-over';
    const unit = drawUnit(w, h);
    const { safe } = fit;

    // The sweep: a horizontal plane going down through the figure, soft and slow.
    if (!still && sweepAt < 0 && now - born > ENTER_MS * 0.6) sweepAt = now;
    if (!still && sweepAt >= 0 && now - sweepAt > SWEEP_EVERY_MS) sweepAt = now;
    const st = still || sweepAt < 0 ? -1 : (now - sweepAt) / SWEEP_MS;
    const span = maxY - minY + 0.3;
    const sweepY = st >= 0 && st <= 1 ? minY - 0.15 + st * span : NaN;

    const glow = (c: RGB, on: boolean): void => {
      ctx.shadowColor = on && night ? rgba(c, 0.85) : 'transparent';
      ctx.shadowBlur = on && night ? unit * 4 : 0;
    };
    const dot = (p: P3, from: P3 | undefined, tone: RGB, boost: number): void => {
      const pp =
        enter < 1 && from
          ? {
              x: p.x + from.x * (1 - enter),
              y: p.y + from.y * (1 - enter),
              z: p.z + from.z * (1 - enter),
            }
          : p;
      const q = at(pp);
      const depth = Math.max(0, Math.min(1, (q.z + 0.6) / 1.1));
      const lit = Number.isNaN(sweepY) ? 0 : Math.max(0, 1 - Math.abs(p.y - sweepY) / 0.12) * 0.6;
      const a = (night ? 0.28 : 0.42) + depth * 0.4 + lit * 0.45 + boost;
      ctx.fillStyle = lit > 0.3 ? rgba(light, a * enter) : rgba(tone, a * enter);
      const r = unit * (0.5 + depth * 0.55 + boost * 0.6) * q.k;
      ctx.fillRect(q.x - r / 2, q.y - r / 2, r, r);
    };

    // Back to front.
    const order = figure.parts
      .map((part, i) => ({ part, i, z: at(part.anchor).z }))
      .sort((a, b) => a.z - b.z);

    for (const { part, i } of order) {
      const from = scatter[i];
      part.points.forEach((p, n) => dot(p, from?.points[n], line, 0));
      (part.glow ?? []).forEach((p, n) => dot(p, from?.glow[n], light, 0.25));
      if (enter < 0.55) continue;
      const ca = (enter - 0.55) / 0.45;
      const anchorZ = at(part.anchor).z;

      for (const s of part.spheres ?? []) {
        const q = at(s.c);
        ctx.lineWidth = unit * 1.1;
        ctx.strokeStyle = rgba(line, 0.9 * ca);
        glow(line, true);
        ctx.beginPath();
        ctx.arc(q.x, q.y, s.r * q.k * scale, 0, TAU);
        ctx.stroke();
      }
      for (const stack of part.busts ?? []) {
        const left: Q[] = [];
        const right: Q[] = [];
        for (const ring of stack) {
          let lo: Q | null = null;
          let hi: Q | null = null;
          for (const p of ring) {
            const q = at(p);
            if (!lo || q.x < lo.x) lo = q;
            if (!hi || q.x > hi.x) hi = q;
          }
          if (lo && hi) {
            left.push(lo);
            right.push(hi);
          }
        }
        ctx.lineWidth = unit * 1.1;
        ctx.strokeStyle = rgba(line, 0.9 * ca);
        glow(line, true);
        ctx.beginPath();
        left.forEach((q, n) => (n === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
        ctx.moveTo(right[0]?.x ?? 0, right[0]?.y ?? 0);
        right.forEach((q) => ctx.lineTo(q.x, q.y));
        ctx.stroke();
      }
      for (const s of part.strokes ?? []) {
        const isLight = s.tone === 'light';
        const tone = isLight ? light : line;
        const alpha = (s.alpha ?? (isLight ? 0.85 : 0.9)) * ca;
        const width = unit * (s.width ?? (isLight ? 0.8 : 1.1));
        const qs = s.pts.map(at);
        if (s.closed && qs[0]) qs.push(qs[0]);
        if (!s.fade) {
          ctx.lineWidth = width;
          ctx.strokeStyle = rgba(tone, alpha);
          glow(tone, true);
          ctx.beginPath();
          qs.forEach((q, n) => (n === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
          ctx.stroke();
          continue;
        }
        // Front run bright with glow, back run dim without: the far side reads as far.
        for (const front of [false, true]) {
          ctx.lineWidth = front ? width : width * 0.7;
          ctx.strokeStyle = rgba(tone, front ? alpha : alpha * 0.32);
          glow(tone, front);
          ctx.beginPath();
          for (let n = 1; n < qs.length; n += 1) {
            const a = qs[n - 1];
            const b = qs[n];
            if (!a || !b) continue;
            if ((a.z + b.z) / 2 >= anchorZ !== front) continue;
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
          ctx.stroke();
        }
      }
      glow(line, false);
    }

    // The sweep's line, faint, only across the figure's width.
    if (!Number.isNaN(sweepY)) {
      const y = project({ x: 0, y: sweepY, z: 0 }, v).y;
      // Inside the safe rectangle only: the sweep is drawing, not shape, and never meets the edge.
      if (y - unit * 0.5 >= safe.y0 && y + unit * 0.5 <= safe.y1) {
        const g = ctx.createLinearGradient(safe.x0, 0, safe.x1, 0);
        g.addColorStop(0, rgba(light, 0));
        g.addColorStop(0.5, rgba(light, night ? 0.45 : 0.38));
        g.addColorStop(1, rgba(light, 0));
        ctx.fillStyle = g;
        ctx.fillRect(safe.x0, y - unit * 0.5, safe.x1 - safe.x0, unit);
      }
    }

    // Fine motes at depth, rising slowly, breathing (never blinking).
    if (!still) {
      for (const m of motes) {
        m.p.y -= (m.speed * dt) / 1000;
        if (m.p.y < minY - 0.1) m.p.y = maxY;
        const q = project(
          { x: m.p.x + Math.sin(now / 2400 + m.phase) * 0.03, y: m.p.y, z: m.p.z },
          v,
        );
        const r = unit * 0.6 * q.k;
        // Motes live inside the safe rectangle: they never reach the box edge.
        if (q.x - r < safe.x0 || q.x + r > safe.x1 || q.y - r < safe.y0 || q.y + r > safe.y1)
          continue;
        const tw = 0.4 + 0.2 * Math.sin((now / MOTE_BREATH_MS) * TAU + m.phase);
        ctx.fillStyle = rgba(light, tw * enter * (night ? 0.75 : 0.55));
        ctx.fillRect(q.x - r / 2, q.y - r / 2, r, r);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  const frame = (now: number): void => {
    raf = 0;
    if (!visible || document.hidden) return;
    draw(now, false);
    raf = requestAnimationFrame(frame);
  };
  function wake(): void {
    if (reduce.matches) {
      draw(performance.now(), true);
      return;
    }
    if (!raf && visible && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }
  const sleep = (): void => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  readColours();
  resize();
  host.dataset['holoEstado'] = 'listo';
  new ResizeObserver(() => {
    resize();
    // Paint at once: resizing a canvas clears it, and a blank frame would flash.
    if (w > 1 && h > 1) {
      draw(performance.now(), reduce.matches);
      wake();
    }
  }).observe(host);
  // Seen = on screen and not folded away (the sticky head folds to its bar past its top).
  const head = host.closest<HTMLElement>('[data-section-header]');
  let onScreen = false;
  const update = (): void => {
    const was = visible;
    visible = onScreen && !(head && head.hasAttribute('data-compacta'));
    host.dataset['holoEstado'] = visible ? 'activo' : 'pausa';
    if (visible === was) return;
    if (visible) {
      // Seen again after a swipe away: gather once more.
      if (!reduce.matches && born >= 0 && performance.now() - born > ENTER_MS * 3)
        born = performance.now();
      wake();
    } else sleep();
  };
  new IntersectionObserver((entries) => {
    onScreen = entries.some((entry) => entry.isIntersecting);
    update();
  }).observe(host);
  if (head)
    new MutationObserver(update).observe(head, {
      attributes: true,
      attributeFilter: ['data-compacta'],
    });
  document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : wake()));
  reduce.addEventListener('change', () => {
    sleep();
    resize(); // the rest diameter is the still frame's or the sway's: one scale per mode
    wake();
  });
  new MutationObserver(() => {
    readColours();
    wake();
    if (reduce.matches) draw(performance.now(), true);
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-modo', 'data-paleta', 'class'],
  });
}
