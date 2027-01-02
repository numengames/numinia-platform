/**
 * The map's behaviour, the platform's own copy of numinia.org's: the transplanted page's
 * script never runs here. A press selects, the panel changes, its «Open» goes in.
 */
export function startArchiveMap(root: HTMLElement): void {
  const all = <T extends Element = HTMLElement>(selector: string): T[] => [
    ...root.querySelectorAll<T>(selector),
  ];
  const svg = root.querySelector('svg.astro');
  const tip = root.querySelector<HTMLElement>('[data-map-tip]');
  const panel = root.querySelector<HTMLElement>('.ctx');
  const panels = all('.panel');
  const segments = all<SVGGElement>('.seg');
  const districts = all<SVGGElement>('.dist');
  const lenses = all('[data-lens]');
  let current = '';

  // On narrow screens the districts are buttons under the map: crop the rim margin.
  const fit = (): void =>
    svg?.setAttribute('viewBox', window.innerWidth <= 1000 ? '64 64 592 592' : '-20 -20 760 760');
  fit();
  window.addEventListener('resize', fit);

  const hideTip = (): void => {
    if (tip) tip.style.opacity = '0';
  };
  const showTip = (element: Element, at?: MouseEvent): void => {
    if (!tip) return;
    const [label = '', text = ''] = (element.getAttribute('data-tip') ?? '').split('|');
    const title = document.createElement('b');
    title.textContent = label;
    tip.replaceChildren(title, text);
    const box = element.getBoundingClientRect();
    const x = at?.clientX ?? box.left + box.width / 2;
    const y = at?.clientY ?? box.bottom;
    tip.style.left = `${Math.min(x + 14, window.innerWidth - 300)}px`;
    tip.style.top = `${Math.min(y + 16, window.innerHeight - 90)}px`;
    tip.style.opacity = '1';
  };
  const hover = window.matchMedia('(hover: hover)').matches;
  all('[data-tip]').forEach((element) => {
    if (hover) element.addEventListener('mousemove', (event) => showTip(element, event));
    element.addEventListener('mouseleave', hideTip);
    element.addEventListener('focus', () => showTip(element));
    element.addEventListener('blur', hideTip);
  });

  const apply = (asked: string): void => {
    current = panels.some((item) => item.dataset['state'] === asked) ? asked : '';
    panels.forEach((item) => (item.hidden = item.dataset['state'] !== current));
    const back = root.querySelector<HTMLElement>('.home-btn');
    if (back) back.hidden = current === '';
    const [kind, ...rest] = current.split('-');
    const id = rest.join('-');
    const lens = kind === 'l' ? lenses.find((item) => item.dataset['lens'] === id) : undefined;
    const painted = lens?.dataset['paints']?.split(' ');
    lenses.forEach((item) => item.classList.toggle('on', item === lens));
    segments.forEach((segment) => {
      const seg = segment.dataset['seg'] ?? '';
      const district = segment.dataset['district'];
      const selected = (kind === 's' && seg === id) || (kind === 'd' && district === id);
      segment.classList.toggle('sel', selected);
      segment.classList.toggle(
        'dim',
        (kind === 'd' && district !== id) || (painted !== undefined && !painted.includes(seg)),
      );
      segment.setAttribute('aria-pressed', String(selected));
    });
    districts.forEach((item) =>
      item.classList.toggle('sel', kind === 'd' && item.dataset['d'] === id),
    );
    all('.dbtn').forEach((button) =>
      button.classList.toggle('sel', button.dataset['go'] === current),
    );
  };

  const remember = (): void =>
    history.replaceState(null, '', current ? `#${current}` : location.pathname + location.search);

  const go = (target: Element): void => {
    const asked = target.getAttribute('data-go') ?? '';
    // Pressing what is already selected (a lens, a district) lets it go.
    apply(asked === current && !target.closest('.ctx') ? '' : asked);
    remember();
    if (current && window.innerWidth <= 1000 && target.closest('svg, .lenses, .dgrid')) {
      panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  root.addEventListener('click', (event) => {
    const target = (event.target as Element).closest('[data-go]');
    if (!target) return;
    event.preventDefault();
    hideTip();
    go(target);
  });
  [...segments, ...districts].forEach((element) =>
    element.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      go(element);
    }),
  );
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !current) return;
    apply('');
    remember();
  });

  apply(location.hash.slice(1));
  if (current) root.scrollIntoView({ block: 'start' });
}
