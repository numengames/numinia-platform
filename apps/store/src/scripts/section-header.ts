/**
 * The behaviour of the section head (chrome/SectionHeader.astro).
 *
 *  · Left hologram: a swipe (≥ 36 px sideways) or ArrowLeft/ArrowRight looks at
 *    another section: its hologram and name show, nothing else happens. A press
 *    then goes to the section looked at; with none looked at, it opens the list
 *    of sections (Esc closes it). The link is a plain link to this section
 *    until the script runs, so nothing here redirects by itself.
 *  · Right sphere: Discover.astro swipes and opens by itself; the arrow keys
 *    on its link also look at the next / previous one (`hidden` swap), and
 *    a press opens the one in sight.
 *  · The sort button presses the page's own list head (`[data-sort="name"]`).
 *  · The filter says how many groups narrow: the number sits on its icon.
 *  · Past the head's top the head folds to the bar (data-compacta).
 */

const SWIPE_PX = 36;

function wireSections(head: HTMLElement): void {
  const link = head.querySelector<HTMLAnchorElement>('[data-cab-sec]');
  const menu = head.querySelector<HTMLElement>('[data-cab-menu]');
  if (!link || !menu) return;
  const holos = [...head.querySelectorAll<HTMLElement>('[data-cab-holo]')];
  const name = head.querySelector<HTMLElement>('[data-cab-sec-name]');
  if (holos.length === 0 || !name) return;
  const here = holos.findIndex((holo) => holo.dataset['cabHolo'] === link.dataset['cabHere']);
  let looking = Math.max(here, 0);
  let swallow = false;

  const look = (step: number): void => {
    looking = (looking + step + holos.length) % holos.length;
    holos.forEach((holo, at) => {
      holo.hidden = at !== looking;
    });
    name.textContent = holos[looking]?.dataset['name'] ?? '';
    // The shared tooltip says the exact name of the section looked at (it follows while it is open).
    link.dataset['ayuda'] = name.textContent;
    link.href = holos[looking]?.dataset['href'] ?? link.href;
    link.dataset['looking'] = looking === here ? '' : 'other';
    closeMenu();
  };
  const closeMenu = (): void => {
    menu.hidden = true;
    link.setAttribute('aria-expanded', 'false');
  };
  const openMenu = (): void => {
    menu.hidden = false;
    link.setAttribute('aria-expanded', 'true');
    menu.querySelector<HTMLElement>('a[aria-current="page"], a')?.focus();
  };

  let downX = 0;
  let down = false;
  link.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    // A swipe may end beyond the clipped link. Capture on the actual hit target:
    // retargeting a plain press to the link would fire a fresh hover on release.
    if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId);
    down = true;
    downX = event.clientX;
    swallow = false;
  });
  link.addEventListener('pointerup', (event) => {
    if (!event.isPrimary || !down) return;
    down = false;
    const dx = event.clientX - downX;
    if (Math.abs(dx) >= SWIPE_PX) {
      swallow = true;
      look(dx < 0 ? 1 : -1);
    }
  });
  link.addEventListener('pointercancel', (event) => {
    if (event.isPrimary) down = false;
  });
  link.addEventListener('dragstart', (event) => event.preventDefault());
  link.addEventListener('click', (event) => {
    if (swallow) {
      event.preventDefault();
      swallow = false;
      return;
    }
    // Looking at another section: the press goes there (the link's own href).
    if (looking !== here) return;
    // Looking at this one: the press opens the list of sections.
    event.preventDefault();
    if (menu.hidden) openMenu();
    else closeMenu();
  });
  link.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      look(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      look(-1);
    } else if (event.key === 'ArrowDown' && menu.hidden) {
      event.preventDefault();
      openMenu();
    }
  });
  menu.addEventListener('keydown', (event) => {
    const options = [...menu.querySelectorAll<HTMLElement>('a')];
    const at = options.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
      link.focus();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      options[(at + 1) % options.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      options[(at - 1 + options.length) % options.length]?.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (
      !menu.hidden &&
      event.target instanceof Node &&
      !menu.contains(event.target) &&
      !link.contains(event.target)
    ) {
      closeMenu();
    }
  });
}

function wireOrb(head: HTMLElement): void {
  const orb = head.querySelector<HTMLElement>('[data-cab-orb]');
  if (!orb) return;
  orb.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const items = [...orb.querySelectorAll<HTMLElement>('[data-discover-item]')];
    if (items.length < 2) return;
    const shown = items.findIndex((item) => !item.hidden);
    const next = (shown + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
    event.preventDefault();
    items.forEach((item, at) => {
      item.hidden = at !== next;
    });
    items[next]?.focus();
    document.dispatchEvent(new CustomEvent('ayuda:refrescar'));
  });
}

function wireBar(head: HTMLElement): void {
  const sort = head.querySelector<HTMLButtonElement>('[data-cab-sort]');
  if (sort) {
    const target = (): HTMLElement | null =>
      document.querySelector<HTMLElement>('[data-list-head] [data-sort="name"]');
    // The list head wires itself on load: wait for it to be there.
    const ready = (): void => {
      sort.hidden = target() === null;
    };
    ready();
    window.addEventListener('load', ready);
    sort.addEventListener('click', () => {
      const button = target();
      if (!button) return;
      button.click();
      const down = button.dataset['dir'] === 'down';
      sort.setAttribute('aria-pressed', 'true');
      sort.dataset['dir'] = down ? 'down' : 'up';
      const label = (down ? sort.dataset['labelDown'] : sort.dataset['labelUp']) ?? '';
      sort.dataset['ayuda'] = label;
      sort.setAttribute('aria-label', label);
    });
  }
  for (const fold of head.querySelectorAll<HTMLElement>('[data-fold]')) {
    const chosen = fold.querySelector<HTMLElement>('[data-fold-chosen]');
    if (!chosen) continue;
    const mark = (): void => {
      const n = /·\s*(\d+)/.exec(chosen.textContent ?? '')?.[1];
      if (n) fold.dataset['narrowed'] = n;
      else delete fold.dataset['narrowed'];
    };
    new MutationObserver(mark).observe(chosen, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    mark();
  }
}

function wireFold(head: HTMLElement): void {
  if (head.hasAttribute('data-still')) return;
  let waiting = false;
  // How far the head must slide up to leave only the bar: the crown's own height (styles/section-header.css, `top`).
  const crown = head.querySelector<HTMLElement>('.cab-cima');
  if (crown) {
    const measure = (): void => head.style.setProperty('--cab-pliegue', `${crown.offsetHeight}px`);
    measure();
    new ResizeObserver(measure).observe(crown);
  }
  const settle = (): void => {
    waiting = false;
    // Two thresholds. The fold no longer changes the document's length, so scrollY is the same before and after it.
    if (window.scrollY > 140) head.setAttribute('data-compacta', '');
    else if (window.scrollY < 40) head.removeAttribute('data-compacta');
  };
  window.addEventListener(
    'scroll',
    () => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(settle);
    },
    { passive: true },
  );
  settle();
}

for (const head of document.querySelectorAll<HTMLElement>('[data-section-header]')) {
  wireSections(head);
  wireOrb(head);
  wireBar(head);
  wireFold(head);
}

export {};
