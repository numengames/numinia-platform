/** The version at the menu's foot opens its panel (chrome/ShellFooter.astro). */
document.querySelectorAll<HTMLButtonElement>('[data-version-toggle]').forEach((button) => {
  const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
  if (!panel) return;
  const set = (open: boolean): void => {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    // The foot ends a bar that scrolls: bring the panel and the signature into view.
    if (open) (button.closest('.pie-cierre') ?? button).scrollIntoView({ block: 'nearest' });
  };
  button.addEventListener('click', () => set(panel.hidden));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    const inside = panel.contains(document.activeElement);
    set(false);
    if (inside) button.focus();
  });
});

export {};
