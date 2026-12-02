/**
 * The island of the «discover» corner (2026-12-02): the picture of the one
 * shown wrapped on a sphere (the WebGL painter of the house's sphere) that
 * follows a drag. A drag long enough spins it once
 * round, and the next one comes up from behind. A short tap still opens the
 * link. Imported only once the corner is in view (Discover.astro).
 *
 * One with no picture of its own (a drawn scene) stays the flat disc: the
 * spin then only swaps. Under reduced motion nothing spins: it swaps at once.
 * Without WebGL the island does nothing and the built corner stays.
 */

import { webglPainter } from '../communities/sphere-island';

export interface DiscoverStage {
  readonly corner: HTMLElement;
  readonly items: readonly HTMLElement[];
  /** The one on show. */
  shown(): number;
  /** Another one, picked but not shown yet. */
  pick(): number;
  show(index: number): void;
}

const FRONT = { yaw: 0, pitch: 0 } as const;
const TAP_PX = 6;
const FLICK_PX = 40;
const SPIN_MS = 800;
const SETTLE_MS = 260;

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Wake a corner; does nothing when the browser cannot draw the sphere. */
export function mountDiscover(stage: DiscoverStage): void {
  const { corner, items } = stage;
  const canvas = document.createElement('canvas');
  canvas.className = 'descubre-gl';
  canvas.setAttribute('aria-hidden', 'true');
  const painter = webglPainter(canvas, () => undefined);
  if (!painter) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pictures = new Map<number, Promise<HTMLImageElement | null>>();
  let turn: { yaw: number; pitch: number } = FRONT;
  let frame = 0;
  let busy = false;

  const picture = (index: number): Promise<HTMLImageElement | null> => {
    const known = pictures.get(index);
    if (known) return known;
    const source = items[index]?.querySelector('img');
    const loading =
      source === null || source === undefined
        ? Promise.resolve(null)
        : new Promise<HTMLImageElement | null>((resolve) => {
            const image = new Image();
            // A world's own picture may come from the world's server: without its leave it stays flat.
            image.crossOrigin = 'anonymous';
            image.onload = () => resolve(image);
            image.onerror = () => resolve(null);
            image.src = source.currentSrc || source.src;
          });
    pictures.set(index, loading);
    return loading;
  };

  /** Put the sphere on the one shown, or leave its flat disc when it has no picture. */
  const place = (index: number, image: HTMLImageElement | null): void => {
    corner.querySelector('.descubre-bola.viva')?.classList.remove('viva');
    const ball = items[index]?.querySelector<HTMLElement>('.descubre-bola');
    if (!ball || !image) {
      canvas.remove();
      return;
    }
    ball.append(canvas);
    ball.classList.add('viva');
    painter.paint(image);
    painter.draw(turn);
  };

  const animate = (
    to: { yaw: number; pitch: number },
    ms: number,
    half?: () => void,
  ): Promise<void> =>
    new Promise((resolve) => {
      cancelAnimationFrame(frame);
      const from = turn;
      const start = performance.now();
      let halved = false;
      const step = (now: number): void => {
        const t = Math.min(1, (now - start) / ms);
        const k = ease(t);
        turn = {
          yaw: from.yaw + (to.yaw - from.yaw) * k,
          pitch: from.pitch + (to.pitch - from.pitch) * k,
        };
        if (!halved && t >= 0.5) {
          halved = true;
          half?.();
        }
        painter.draw(turn);
        if (t < 1) frame = requestAnimationFrame(step);
        else resolve();
      };
      frame = requestAnimationFrame(step);
    });

  const spin = (direction: 1 | -1): void => {
    if (busy || items.length < 2) return;
    busy = true;
    const next = stage.pick();
    void picture(next).then(async (image) => {
      const swap = (): void => {
        stage.show(next);
        place(next, image);
      };
      if (still || !canvas.isConnected) swap();
      else await animate({ yaw: direction * Math.PI * 2, pitch: 0 }, SPIN_MS, swap);
      turn = FRONT;
      painter.draw(turn);
      busy = false;
    });
  };

  // ---- the drag: the sphere follows; long enough, it spins to another ----
  let press: { x: number; y: number; moved: number; total: number; id: number } | null = null;
  let dragged = false;
  corner.addEventListener('pointerdown', (event) => {
    if (busy || !(event.target as Element).closest('.descubre-bola.viva')) return;
    press = { x: event.clientX, y: event.clientY, moved: 0, total: 0, id: event.pointerId };
    dragged = false;
  });
  corner.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    press.x = event.clientX;
    press.y = event.clientY;
    press.moved += Math.abs(dx) + Math.abs(dy);
    press.total += dx;
    if (press.moved <= TAP_PX) return;
    if (!dragged) {
      dragged = true;
      cancelAnimationFrame(frame);
      corner.setPointerCapture(press.id);
      corner.classList.add('arrastrando');
    }
    turn = {
      yaw: turn.yaw - dx * 0.012,
      pitch: Math.max(-0.6, Math.min(0.6, turn.pitch + dy * 0.008)),
    };
    painter.draw(turn);
  });
  const release = (): void => {
    if (!press) return;
    const total = press.total;
    press = null;
    corner.classList.remove('arrastrando');
    if (!dragged) return;
    if (Math.abs(total) >= FLICK_PX && items.length > 1) spin(total > 0 ? -1 : 1);
    else if (still) {
      turn = FRONT;
      painter.draw(turn);
    } else void animate(FRONT, SETTLE_MS);
  };
  corner.addEventListener('pointerup', release);
  corner.addEventListener('pointercancel', release);
  // A drag is not a click: the link stays shut after one.
  corner.addEventListener(
    'click',
    (event) => {
      if (!dragged) return;
      dragged = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
  corner.addEventListener('dragstart', (event) => event.preventDefault());

  new ResizeObserver(() => painter.resize()).observe(canvas);
  const first = stage.shown();
  void picture(first).then((image) => {
    if (stage.shown() === first) place(first, image);
  });
}
