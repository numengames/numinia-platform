/** The phone bar: focus of the «Tú» sheet and of the sideways strips (chrome/PhoneBar.astro). */
/* The «Tú» sheet: when it opens the focus goes to its first entry; when
   it closes (Esc, the veil, «Tú» again, the ×) the focus comes back to
   «Tú» if it was inside. The popover does the rest without JS. While it is
   open, Tab goes round inside it. */
import { liftBy, revealBy, wrapTarget } from '../lib/focus-wrap';
const sheet = document.getElementById('hoja-tu');
const you = document.querySelector<HTMLButtonElement>('[popovertarget="hoja-tu"].bm-tu');
sheet?.addEventListener('toggle', () => {
  const open = sheet.matches(':popover-open');
  you?.setAttribute('aria-expanded', String(open));
  if (open) {
    [...sheet.querySelectorAll<HTMLElement>('a, button')]
      .find((el) => el.checkVisibility())
      ?.focus();
  } else if (
    document.activeElement === null ||
    document.activeElement === document.body ||
    sheet.contains(document.activeElement)
  ) {
    you?.focus();
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Tab' || !sheet?.matches(':popover-open')) return;
  const items = [...sheet.querySelectorAll<HTMLElement>('a[href], button')].filter((el) =>
    el.checkVisibility({ checkVisibilityCSS: true }),
  );
  const current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const next = wrapTarget(items, current, event.shiftKey);
  if (!next) return;
  event.preventDefault();
  next.focus();
});

/* A focused tab of a strip that scrolls sideways comes into view. */
document.addEventListener('focusin', (event) => {
  const item = event.target;
  if (!(item instanceof HTMLElement) || !item.matches(':focus-visible')) return;
  // After the browser's own scroll: what a stuck head still covers moves out from under it.
  requestAnimationFrame(() => {
    for (const head of document.querySelectorAll<HTMLElement>('header.cab-seccion, .lap > nav')) {
      const { position, top } = getComputedStyle(head);
      const box = head.getBoundingClientRect();
      if (position !== 'sticky' || head.contains(item) || box.top > (parseFloat(top) || 0) + 1)
        continue;
      const by = liftBy(item.getBoundingClientRect().top, box.bottom);
      if (by) window.scrollBy({ top: by, behavior: 'instant' });
    }
  });
  for (let strip = item.parentElement; strip; strip = strip.parentElement) {
    if (strip.scrollWidth <= strip.clientWidth) continue;
    if (!['auto', 'scroll'].includes(getComputedStyle(strip).overflowX)) continue;
    strip.scrollLeft += revealBy(item.getBoundingClientRect(), strip.getBoundingClientRect(), 40);
    return;
  }
});
