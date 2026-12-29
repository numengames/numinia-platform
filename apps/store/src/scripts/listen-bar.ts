/**
 * The one listening bar of the page: play/pause, what is sounding, the time,
 * a ruler, the speed and close. It draws whatever source holds the desk
 * (lib/listen.ts) and knows nothing of how that source sounds.
 */
import { createDesk, type ListenSource } from '../lib/listen';
import { clock } from '../lib/speech-position';
import { LISTEN_ICONS } from './listen-icons';
import '../styles/listen-bar.css';

const MARKUP =
  '<button type="button" class="sp-back" data-metric="listen-back"><i aria-hidden="true"></i><span></span>' +
  '<svg width="11" height="11" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208.49,152.49l-72,72a12,12,0,0,1-17,0l-72-72a12,12,0,0,1,17-17L116,187V40a12,12,0,0,1,24,0V187l51.51-51.52a12,12,0,0,1,17,17Z"/></svg></button>' +
  '<div class="sp-card">' +
  '<button type="button" class="sp-btn sp-play" data-metric="listen-play">' +
  LISTEN_ICONS +
  '</button>' +
  '<div class="sp-mid"><div class="sp-meta"><span class="sp-sec"></span><span class="sp-time"></span></div>' +
  '<div class="sp-ruler" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-metric="listen-ruler">' +
  '<svg class="sp-ticks" aria-hidden="true"></svg><div class="sp-halftone" aria-hidden="true"></div>' +
  '<div class="sp-head" aria-hidden="true"></div><div class="sp-peek" aria-hidden="true"><b></b><span></span></div></div></div>' +
  '<button type="button" class="sp-btn sp-rate" data-metric="listen-rate"></button>' +
  '<button type="button" class="sp-btn sp-stop" data-metric="listen-stop"><svg width="13" height="13" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg></button></div>';

function q<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`listen-bar: missing ${selector}`);
  return el;
}

interface Parts {
  dock: HTMLElement;
  play: HTMLButtonElement;
  stop: HTMLButtonElement;
  rate: HTMLButtonElement;
  back: HTMLButtonElement;
  title: HTMLElement;
  time: HTMLElement;
  ruler: HTMLElement;
  ticks: SVGSVGElement;
  peek: HTMLElement;
}

let parts: Parts | null = null;
let shown: ListenSource | null = null;
/** Fraction under the finger while the ruler is dragged. */
let drag: number | null = null;
let drawnMarks = '';

const length = (source: ListenSource): string => {
  const { total } = source.frame();
  return total > 0 ? clock(total) : '–:––';
};

const setBar = (ruler: HTMLElement, fraction: number): void => {
  ruler.style.setProperty('--p', String(fraction));
};

function drawRuler(): void {
  if (!parts || !shown) return;
  const { ruler, ticks } = parts;
  const w = ruler.clientWidth;
  const h = ruler.clientHeight;
  if (!w) return;
  ticks.replaceChildren();
  const line = (x1: number, y1: number, x2: number, y2: number, cls: string): void => {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l.setAttribute('x1', String(x1));
    l.setAttribute('y1', String(y1));
    l.setAttribute('x2', String(x2));
    l.setAttribute('y2', String(y2));
    l.setAttribute('class', cls);
    ticks.appendChild(l);
  };
  const mid = Math.round(h / 2) + 0.5;
  line(0, mid, w, mid, 'sp-hair');
  const step = Math.max(6, w / 90);
  for (let x = 0; x <= w; x += step) {
    const px = Math.round(x) + 0.5;
    line(px, mid - 2.5, px, mid + 2.5, 'sp-mm');
  }
  for (const mark of shown.marks?.() ?? []) {
    const px = Math.round(mark * w) + 0.5;
    line(px, mid - 7, px, mid + 7, 'sp-mark');
  }
}

/** The bar sits under the reading column, not under the window. */
function place(): void {
  if (!parts) return;
  const column = shown?.column
    ? document.querySelector(shown.column)?.getBoundingClientRect()
    : null;
  if (column?.width) {
    parts.dock.style.setProperty('--sp-x', `${column.left + column.width / 2}px`);
    parts.dock.style.setProperty('--sp-w', `${column.width}px`);
  } else {
    parts.dock.style.removeProperty('--sp-x');
    parts.dock.style.removeProperty('--sp-w');
  }
}

function draw(source: ListenSource): void {
  if (!parts) return;
  const { state, title, at, total, rate } = source.frame();
  const { strings } = source;
  const fraction = total > 0 ? Math.min(1, at / total) : 0;
  if (parts.title.textContent !== title) parts.title.textContent = title;
  const now = clock(at);
  const all = length(source);
  parts.time.textContent = `${now} / ${all}`;
  if (drag === null) setBar(parts.ruler, fraction);
  parts.ruler.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
  parts.ruler.setAttribute(
    'aria-valuetext',
    strings.positionText.replace('{at}', now).replace('{total}', all),
  );
  parts.play.classList.toggle('is-playing', state === 'playing');
  parts.play.setAttribute('aria-label', state === 'playing' ? strings.pause : strings.play);
  parts.rate.textContent = `${rate}×`;
  parts.rate.dataset['rate'] = String(rate);
  parts.rate.setAttribute('aria-label', strings.rateAria.replace('{rate}', String(rate)));
  const marks = (source.marks?.() ?? []).join();
  if (marks !== drawnMarks) {
    drawnMarks = marks;
    drawRuler();
  }
}

function build(): Parts {
  if (parts) return parts;
  const dock = document.createElement('div');
  dock.className = 'sp-dock';
  dock.setAttribute('role', 'region');
  dock.innerHTML = MARKUP;
  const p: Parts = {
    dock,
    play: q(dock, '.sp-play'),
    stop: q(dock, '.sp-stop'),
    rate: q(dock, '.sp-rate'),
    back: q(dock, '.sp-back'),
    title: q(dock, '.sp-sec'),
    time: q(dock, '.sp-time'),
    ruler: q(dock, '.sp-ruler'),
    ticks: q(dock, '.sp-ticks'),
    peek: q(dock, '.sp-peek'),
  };
  parts = p;
  p.play.addEventListener('click', () => shown?.toggle());
  p.stop.addEventListener('click', () => shown?.stop());
  p.rate.addEventListener('click', () => shown?.cycleRate());
  p.back.addEventListener('click', () => shown?.back?.());

  const { ruler, peek } = p;
  const fromX = (clientX: number): number => {
    const r = ruler.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  };
  const showPeek = (fraction: number, clientX: number): void => {
    if (!shown) return;
    const { when, text } = shown.preview(fraction);
    q(peek, 'b').textContent = when;
    q(peek, 'span').textContent = text;
    const r = ruler.getBoundingClientRect();
    const half = (peek.offsetWidth || 220) / 2;
    const x = Math.min(
      Math.max(clientX - r.left, half - r.left + 10),
      innerWidth - 10 - half - r.left,
    );
    peek.style.left = `${x}px`;
    ruler.classList.add('is-peek');
  };
  ruler.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || drag !== null) showPeek(fromX(e.clientX), e.clientX);
    if (drag !== null) {
      drag = fromX(e.clientX);
      setBar(ruler, drag);
    }
  });
  ruler.addEventListener('pointerleave', () => {
    if (drag === null) ruler.classList.remove('is-peek');
  });
  ruler.addEventListener('pointerdown', (e) => {
    ruler.setPointerCapture(e.pointerId);
    ruler.classList.add('is-drag');
    drag = fromX(e.clientX);
    setBar(ruler, drag);
    showPeek(drag, e.clientX);
  });
  ruler.addEventListener('pointerup', () => {
    if (drag === null) return;
    ruler.classList.remove('is-drag', 'is-peek');
    const fraction = drag;
    drag = null;
    shown?.seek(fraction);
  });
  ruler.addEventListener('pointercancel', () => {
    drag = null;
    ruler.classList.remove('is-drag', 'is-peek');
    if (shown) draw(shown);
  });
  ruler.addEventListener('keydown', (e) => {
    const to =
      e.key === 'ArrowRight'
        ? 'forward'
        : e.key === 'ArrowLeft'
          ? 'back'
          : e.key === 'Home'
            ? 'start'
            : null;
    if (!to) return;
    e.preventDefault();
    shown?.step(to);
  });
  addEventListener('resize', () => {
    if (!shown) return;
    place();
    drawRuler();
  });
  // Bound with the bar, never on load: islands import this module on the server.
  // A video (or any player of the page's own) that starts takes the floor too.
  document.addEventListener(
    'play',
    (e) => {
      if (e.target instanceof HTMLMediaElement && !e.target.muted) listenDesk.clear();
    },
    true,
  );
  addEventListener('pagehide', () => listenDesk.clear());
  document.addEventListener('astro:before-swap', () => listenDesk.clear());
  return p;
}

/** Where the bar was last padded, to give the space back. */
let padded: HTMLElement | null = null;
const unpad = (): void => {
  if (padded) padded.style.paddingBottom = '';
  padded = null;
};

export const listenDesk = createDesk({
  show(source) {
    const p = build();
    shown = source;
    drag = null;
    // A modal dialog is in the top layer: the bar has to live inside it.
    const home = source.element?.closest<HTMLElement>('dialog:modal') ?? document.body;
    if (p.dock.parentElement !== home) home.appendChild(p.dock);
    for (const media of document.querySelectorAll<HTMLMediaElement>('video, audio'))
      if (!media.paused && !media.muted) media.pause();
    const { strings } = source;
    p.dock.setAttribute('aria-label', strings.player);
    p.ruler.setAttribute('aria-label', strings.position);
    p.stop.setAttribute('aria-label', strings.stop);
    p.back.hidden = !source.back;
    q(p.back, 'span').textContent = strings.back ?? '';
    drawnMarks = '';
    draw(source);
    p.dock.classList.add('is-on');
    document.body.classList.add('sp-on');
    place();
    unpad();
    padded = home;
    padded.style.paddingBottom = `${p.dock.getBoundingClientRect().height + 34}px`;
    requestAnimationFrame(drawRuler);
  },
  draw,
  hide() {
    const element = shown?.element;
    shown = null;
    drag = null;
    if (!parts) return;
    const focused = parts.dock.contains(document.activeElement);
    parts.dock.classList.remove('is-on');
    document.body.classList.remove('sp-on');
    unpad();
    if (focused && element instanceof HTMLElement && element.isConnected) element.focus();
  },
});
