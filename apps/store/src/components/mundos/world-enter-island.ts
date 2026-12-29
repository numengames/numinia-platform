/**
 * The sphere opens into the world (2026-12-04). Imported only when the
 * sphere of a world's page is tapped while signed in (WorldView.tsx): an
 * overlay starts at the sphere's circle and grows (about 600 ms, ease in
 * and out) to cover the viewport, its picture darkening into the engine's
 * loading screen — the moon, «Cargando», the world's name, its cover blurred
 * behind. The pass is fetched meanwhile; when both are done the tab goes to
 * the world (the same tab). Esc or a second tap before that gives the page
 * back; so does coming back to it from the bfcache. Under reduced motion
 * nothing grows: the loading screen is there at once.
 *
 * The geometry and the order of events are lib/world-enter.ts, tested there.
 */

import {
  clipCircle,
  coverRadius,
  entryStep,
  IDLE,
  slowDue,
  SLOW_MS,
  startCircle,
  type Entry,
  type EntryEvent,
} from '../../lib/world-enter';
import './world-enter.css';

const GROW_MS = 600;
const FADE_MS = 160;
const SVG_NS = 'http://www.w3.org/2000/svg';

export interface EnterRun {
  /** The round element the disc starts from. */
  readonly sphere: HTMLElement;
  /** The world's name, under the loading text. */
  readonly name: string;
  /** The label of the dialog: «Entrar en <name>». */
  readonly label: string;
  /** «Cargando». */
  readonly loading: string;
  /** After 8 s without an answer: «it is slow, tap or Esc to go back». Empty: no note. */
  readonly slow?: string;
  /** The world's cover, blurred behind the screen; null when it has none. */
  readonly cover: string | null;
  /** The address of the world with the pass, or null when there is none. */
  readonly fetchAddress: () => Promise<string | null>;
  /** Send the tab to the world. */
  readonly go: (address: string) => void;
  /** The world did not open: the page is back. */
  readonly failed: () => void;
}

interface Active {
  readonly run: EnterRun;
  readonly root: HTMLElement;
  readonly col: HTMLElement;
  readonly opener: Element | null;
  readonly growth: Animation | null;
  /** The timer that brings the slow note; cleared when the overlay goes. */
  readonly slowTimer: number;
}

const stillMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let entry: Entry = IDLE;
let active: Active | null = null;

/** The crescent moon of the engine's loading screen. */
function moon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('width', '64');
  svg.setAttribute('height', '64');
  svg.setAttribute('aria-hidden', 'true');
  const mask = document.createElementNS(SVG_NS, 'mask');
  mask.setAttribute('id', 'mc-luna');
  const full = document.createElementNS(SVG_NS, 'rect');
  full.setAttribute('width', '64');
  full.setAttribute('height', '64');
  full.setAttribute('fill', '#fff');
  const bite = document.createElementNS(SVG_NS, 'circle');
  bite.setAttribute('cx', '40');
  bite.setAttribute('cy', '24');
  bite.setAttribute('r', '22');
  bite.setAttribute('fill', '#000');
  mask.append(full, bite);
  const defs = document.createElementNS(SVG_NS, 'defs');
  defs.append(mask);
  const disc = document.createElementNS(SVG_NS, 'circle');
  disc.setAttribute('cx', '32');
  disc.setAttribute('cy', '32');
  disc.setAttribute('r', '26');
  disc.setAttribute('fill', '#eef2f6');
  disc.setAttribute('mask', 'url(#mc-luna)');
  svg.append(defs, disc);
  return svg;
}

function build(run: EnterRun): { root: HTMLElement; col: HTMLElement } {
  const root = document.createElement('div');
  root.className = 'mundo-carga';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-busy', 'true');
  root.setAttribute('aria-label', run.label);
  root.tabIndex = -1;
  if (run.cover !== null) {
    const back = document.createElement('div');
    back.className = 'mc-fondo';
    back.style.backgroundImage = `url(${JSON.stringify(run.cover)})`;
    root.append(back);
  }
  const col = document.createElement('div');
  col.className = 'mc-col';
  const text = document.createElement('p');
  text.className = 'mc-texto';
  const dots = document.createElement('span');
  dots.className = 'mc-puntos';
  dots.setAttribute('aria-hidden', 'true');
  text.append(run.loading, dots);
  const name = document.createElement('p');
  name.className = 'mc-nombre';
  name.textContent = run.name;
  const pieces = document.createElement('p');
  pieces.className = 'mc-piezas'; // the line the engine fills with its progress: empty here, but it takes the same room
  col.append(moon(), text, name, pieces);
  root.append(col);
  return { root, col };
}

/** Take the overlay away; `fade` lets it go softly (not under reduced motion, not when leaving a bfcache). */
function clear(fade: boolean): void {
  const gone = active;
  if (gone) window.clearTimeout(gone.slowTimer);
  active = null;
  entry = IDLE;
  document.removeEventListener('keydown', onKey, true);
  if (!gone) return;
  const finish = (): void => {
    gone.growth?.cancel();
    gone.root.remove();
    if (gone.opener instanceof HTMLElement && gone.opener.isConnected) {
      gone.opener.focus({ preventScroll: true });
    }
  };
  if (fade && typeof gone.root.animate === 'function') {
    gone.root.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_MS,
      fill: 'forwards',
    }).onfinish = finish;
  } else finish();
}

/** The note of a slow entry: fades in over the foot of the screen, so the moon and the lines do not move. */
function speakSlow(here: Active): void {
  const words = here.run.slow ?? '';
  if (words === '' || !slowDue(entry)) return;
  const note = document.createElement('p');
  note.className = 'mc-aviso';
  note.setAttribute('role', 'status');
  note.textContent = words;
  here.root.append(note);
  note.animate?.([{ opacity: 0 }, { opacity: 1 }], {
    duration: 220,
    easing: 'cubic-bezier(.2,0,0,1)',
  });
}

function dispatch(event: EntryEvent): void {
  const here = active;
  if (!here) return;
  const step = entryStep(entry, event);
  entry = step.entry;
  if (step.go !== undefined) here.run.go(step.go);
  else if (step.failed) {
    clear(!stillMotion());
    here.run.failed();
  } else if (step.restore) clear(!stillMotion());
}

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    dispatch({ kind: 'cancel' });
  } else if (event.key === 'Tab') {
    // The dialog holds the focus: there is nothing else to reach.
    event.preventDefault();
    active?.root.focus({ preventScroll: true });
  }
}

// Coming back to the page from the bfcache: it is the page as it was, the overlay gone.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) clear(false);
});

/** Start the entry; a call while one is running is a second tap, which cancels it. */
export function openWorld(run: EnterRun): void {
  if (active) {
    dispatch({ kind: 'tap' });
    return;
  }
  entry = entryStep(IDLE, { kind: 'tap' }).entry;
  const { root, col } = build(run);
  const from = startCircle(run.sphere.getBoundingClientRect());
  const to = coverRadius(from, window.innerWidth, window.innerHeight);
  const still = stillMotion();
  document.body.append(root);
  let growth: Animation | null = null;
  if (!still) {
    growth = root.animate(
      [{ clipPath: clipCircle(from, from.r) }, { clipPath: clipCircle(from, to) }],
      { duration: GROW_MS, easing: 'ease-in-out', fill: 'forwards' },
    );
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
    root.querySelector('.mc-fondo')?.animate(
      [
        { filter: 'blur(0px) brightness(1)', transform: 'scale(1)' },
        { filter: 'blur(24px) brightness(0.45)', transform: 'scale(1.1)' },
      ],
      { duration: GROW_MS, easing: 'ease-in-out' },
    );
    col.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: GROW_MS * 0.5,
      delay: GROW_MS * 0.5,
      easing: 'ease-in',
      fill: 'backwards',
    });
  }
  const slowTimer = window.setTimeout(() => {
    if (active === mine) speakSlow(mine);
  }, SLOW_MS);
  active = { run, root, col, opener: document.activeElement, growth, slowTimer };
  const mine: Active = active;
  root.addEventListener('click', () => dispatch({ kind: 'tap' }));
  document.addEventListener('keydown', onKey, true);
  root.focus({ preventScroll: true });
  if (growth) {
    growth.finished.then(
      () => {
        if (active === mine) dispatch({ kind: 'grown' });
      },
      () => undefined,
    );
  } else dispatch({ kind: 'grown' });
  void run.fetchAddress().then((address) => {
    if (active === mine) dispatch({ kind: 'pass', address });
  });
}
