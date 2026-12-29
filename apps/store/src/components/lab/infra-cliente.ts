/** The machines room in the browser: the notice to copy, and the charts following the list. */
const NOTICE = '#infra-notice';

async function copyNotice(box: HTMLElement): Promise<void> {
  const said = box.querySelector<HTMLElement>('[data-notice-said]');
  const text = box.querySelector('[data-notice-text]')?.textContent ?? '';
  let done = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    done = false;
  }
  box.dataset.shown = '';
  if (said) said.textContent = (done ? box.dataset.copied : box.dataset.byHand) ?? '';
  box.focus();
}

export function mountMachines(): void {
  const room = document.querySelector<HTMLElement>('[data-infra]');
  if (!room) return;
  const box = room.querySelector<HTMLElement>('[data-notice]');
  // Before the card's own listener, which would only jump to the notice.
  if (box)
    document.addEventListener(
      'click',
      (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target?.closest(`a[href="${NOTICE}"], [data-href="${NOTICE}"] [data-pz-name]`)) return;
        event.preventDefault();
        event.stopPropagation();
        void copyNotice(box);
      },
      true,
    );

  document.getElementById('lab-infra')?.addEventListener('list:render', (event) => {
    const { rows } = (event as CustomEvent<{ rows: readonly HTMLElement[] }>).detail;
    const seen = new Set(rows.filter((row) => !row.hidden).map((row) => row.dataset.id));
    for (const chart of room.querySelectorAll<HTMLElement>('[data-of]')) {
      const ids = (chart.dataset.of ?? '').split(' ').filter(Boolean);
      chart.hidden = ids.length > 0 && !ids.some((id) => seen.has(id));
    }
  });
}
