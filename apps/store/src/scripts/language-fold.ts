/** The language menu of the rail and the foot (chrome/LanguageFold.astro). */
import { keepLanguageChoice } from './language-choice';
keepLanguageChoice();

// The list is a compact side panel: it hangs from the menu's edge, level with the globe, and never
// pushes the bar (fixed, placed here; without JS it is the same panel at the foot's edge). Esc or a
// press outside closes it, and the focus goes back to the globe. Plain links either way.
document.querySelectorAll<HTMLDetailsElement>('[data-lang-menu]').forEach((menu) => {
  const summary = menu.querySelector('summary');
  const panel = menu.querySelector<HTMLElement>('ul');
  if (!summary || !panel) return;
  const place = (): void => {
    const edge =
      summary.closest('.rail')?.getBoundingClientRect().right ??
      summary.getBoundingClientRect().right;
    const anchor = summary.getBoundingClientRect();
    const room = innerHeight - 16;
    const height = Math.min(panel.offsetHeight, room);
    panel.style.left = `${Math.round(edge + 8)}px`;
    panel.style.top = `${Math.round(Math.max(8, Math.min(anchor.bottom - height, innerHeight - height - 8)))}px`;
    panel.style.bottom = 'auto';
  };
  const close = (back: boolean): void => {
    if (!menu.open) return;
    const inside = menu.contains(document.activeElement);
    menu.open = false;
    if (back || inside) summary.focus();
  };
  menu.addEventListener('toggle', () => {
    if (menu.open) place();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close(true);
  });
  document.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Node && !menu.contains(event.target)) close(false);
  });
  addEventListener('resize', () => menu.open && place());
  document.addEventListener('scroll', () => menu.open && place(), { capture: true, passive: true });
});
