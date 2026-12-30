/** The footer's epitaph (chrome/ShellFooter.astro). */
// The epitaph: click/tap toggles it (aria-expanded), Escape closes it and
// keeps it hushed until the pointer or the focus leaves the skull. Each
// copy of the footer (the rail's, the phone's) has its own. The bubble
// floats `fixed` in the window (lib/epitaph-tip.ts): the rail it sits in
// scrolls and clips its own box, so it is placed and re-placed every time
// it is about to show, read straight off the skull's own position.
import { placeEpitaph } from '../lib/epitaph-tip';

document.querySelectorAll<HTMLElement>('[data-epitaph]').forEach((box) => {
  const button = box.querySelector('button');
  const tip = box.querySelector<HTMLElement>('.bocadillo');
  if (!button) return;
  const set = (open: boolean): void => {
    button.setAttribute('aria-expanded', String(open));
    box.toggleAttribute('data-open', open);
  };
  if (!tip) {
    // The rail's copy: the common tooltip (RailTips) shows on hover and focus by itself. A click or a
    // tap keeps it (RailTips hides it on every press, so it is asked again once the press is over, by
    // the same focus event it listens to); a second one, Esc, the pointer or the focus leaving close it.
    const ask = (open: boolean): void => {
      window.setTimeout(() => {
        (open ? button : document.body).dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      }, 170);
    };
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      set(open);
      ask(open);
    });
    const close = (): void => set(false);
    box.addEventListener('mouseleave', close);
    box.addEventListener('focusout', close);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close();
    });
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (event.target instanceof Node && !box.contains(event.target)) close();
      },
      { capture: true, passive: true },
    );
    return;
  }
  const place = (): void => {
    const anchor = button.getBoundingClientRect();
    const point = placeEpitaph(
      anchor,
      { width: tip.offsetWidth, height: tip.offsetHeight },
      { width: innerWidth, height: innerHeight },
    );
    tip.style.top = `${point.top}px`;
    tip.style.left = `${point.left}px`;
    tip.toggleAttribute('data-placed', true);
  };
  box.addEventListener('mouseenter', place);
  box.addEventListener('focusin', place);
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    box.removeAttribute('data-hushed');
    if (open) place();
    set(open);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (box.hasAttribute('data-open') || box.matches(':hover, :focus-within')) {
      set(false);
      box.setAttribute('data-hushed', '');
    }
  });
  const unhush = (): void => box.removeAttribute('data-hushed');
  box.addEventListener('mouseleave', unhush);
  box.addEventListener('focusout', unhush);
  document.addEventListener('click', (event) => {
    if (event.target instanceof Node && !box.contains(event.target)) set(false);
  });
  addEventListener('resize', () => {
    if (box.hasAttribute('data-open') || box.matches(':hover, :focus-within')) place();
  });
  document.addEventListener(
    'scroll',
    () => {
      if (box.hasAttribute('data-open') || box.matches(':hover, :focus-within')) place();
    },
    { capture: true, passive: true },
  );
});
