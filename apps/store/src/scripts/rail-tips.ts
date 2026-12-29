/** The folded rails' tooltip (chrome/RailTips.astro). */
import { placeBubble } from '../lib/rail-tip';

const tip = document.getElementById('rail-tip');
let owner: HTMLElement | null = null;
let timer = 0;
const hide = (): void => {
  clearTimeout(timer);
  owner = null;
  if (tip) tip.hidden = true;
};
const later = (): void => {
  clearTimeout(timer);
  timer = window.setTimeout(hide, 300);
};
const show = (element: HTMLElement): void => {
  const side = element.closest('[data-place-strip], [data-list-toolbar]')
    ? 'city'
    : element.closest<HTMLElement>('[data-rail]')?.dataset['rail'];
  if (!tip || (side !== 'city' && side !== 'you')) {
    return hide();
  }
  clearTimeout(timer);
  owner = element;
  // The name, and under it what the place is when the item says it (a community's kind).
  tip.replaceChildren(element.dataset['railTip'] ?? '');
  const sub = element.dataset['railTipSub'];
  if (sub) {
    const line = document.createElement('span');
    line.className = 'tip-sub';
    line.textContent = sub;
    tip.append(line);
  }
  tip.style.top = '0px';
  tip.style.left = '0px';
  tip.hidden = false;
  // Hung 1 cm up and to the right from the control's top right vertex, pointer or keyboard alike; set before the first paint.
  const place = placeBubble(
    element.getBoundingClientRect(),
    { width: tip.offsetWidth, height: tip.offsetHeight },
    { width: innerWidth, height: innerHeight },
  );
  tip.toggleAttribute('data-abajo', place.below);
  tip.style.top = `${place.top}px`;
  tip.style.left = `${place.left}px`;
};
const tipped = (target: EventTarget | null): HTMLElement | null =>
  target instanceof Element
    ? target.closest<HTMLElement>(
        '[data-rail] [data-rail-tip], [data-place-strip] [data-rail-tip], [data-list-toolbar] [data-rail-tip]',
      )
    : null;
document.addEventListener('pointerover', (event) => {
  if (event.pointerType === 'touch') return;
  if (tip && event.target instanceof Node && tip.contains(event.target)) return clearTimeout(timer);
  const element = tipped(event.target);
  if (element && element !== owner) show(element);
  else if (element) clearTimeout(timer);
  else if (owner) later();
});
document.addEventListener('focusin', (event) => {
  // A press focuses the button after its pointerdown: that is not a keyboard visit.
  if (pressed) return;
  const element = tipped(event.target);
  if (element) show(element);
  else hide();
});
document.addEventListener(
  'scroll',
  (event) => {
    // Keyboard focus can scroll the rail just after focusin. Follow the button
    // while it remains in that scrollport, but never revive a dismissed tip.
    const rail = event.target;
    if (owner?.matches(':focus-visible') && rail instanceof Element && rail.contains(owner)) {
      const button = owner.getBoundingClientRect();
      const bounds = rail.getBoundingClientRect();
      if (
        button.bottom > Math.max(0, bounds.top) &&
        button.top < Math.min(innerHeight, bounds.bottom)
      ) {
        return show(owner);
      }
    }
    hide();
  },
  { capture: true, passive: true },
);
// A click opens a menu under the button: the tooltip gives way to it.
let pressed = false;
document.addEventListener(
  'pointerdown',
  () => {
    hide();
    pressed = true;
    window.setTimeout(() => (pressed = false), 150);
  },
  { capture: true, passive: true },
);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && tip && !tip.hidden) hide();
});

/** Answers the event that asked for this file, which happened before anyone here was listening. */
export const answer = (event: Event): void => {
  const element = tipped(event.target);
  if (!element || owner) return;
  if (event.type === 'focusin' ? element.matches(':focus-visible') : false) show(element);
  if (!(event instanceof PointerEvent) || event.type !== 'pointerover') return;
  if (event.pointerType !== 'touch' && element.matches(':hover')) show(element);
};
