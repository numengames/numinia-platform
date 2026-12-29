/** The frame in the browser: it waits for a silent workshop. */

const ASK_EVERY_MS = 15_000;

/** The workshop is off: ask now and then, and draw the page again once it answers. */
export function waitForWorkshop(): void {
  if (!document.querySelector('[data-lab-state="down"]')) return;
  const count = document.querySelector<HTMLElement>(
    '[data-list-toolbar="lab-down"] [data-recount]',
  );
  // No figure is known: the bar must not say «0 of 0».
  const blank = (): void => {
    if (count && !count.textContent?.startsWith('—'))
      count.textContent = (count.dataset['recount'] ?? '').replace(/\{\w+\}/g, '—');
  };
  if (count)
    new MutationObserver(blank).observe(count, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  blank();
  setInterval(() => {
    if (document.hidden) return;
    fetch('/api/admin/lab', { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((answer: { lab?: { reachable?: boolean } | null } | null) => {
        if (answer?.lab?.reachable === true) location.reload();
      })
      .catch(() => undefined);
  }, ASK_EVERY_MS);
}
