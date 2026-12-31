/** The servers list in the browser: the machine drawn on each card, and the charts following the list. */
const room = document.querySelector<HTMLElement>('[data-servers]');
const list = document.getElementById('servers');

if (room && list) {
  const art = room.querySelector<HTMLTemplateElement>('template[data-servers-art]');
  for (const place of list.querySelectorAll('.pz-carta [data-pz-art]'))
    if (art) place.replaceChildren(document.importNode(art.content, true));

  const charts = room.querySelector<HTMLElement>('[data-list-panel="servers"]');
  const note = charts?.lastElementChild ?? null;
  const recount = room.querySelector<HTMLElement>('[data-recount]');
  list.addEventListener('list:render', (event) => {
    const { rows } = (event as CustomEvent<{ rows: readonly HTMLElement[] }>).detail;
    for (const row of rows) {
      const chart = charts?.querySelector<HTMLElement>(
        `[data-server="${CSS.escape(row.dataset.id ?? '')}"]`,
      );
      if (!chart) continue;
      chart.hidden = row.hidden;
      charts?.insertBefore(chart, note);
    }
    // Nothing could be read: neither figure is known.
    if (room.dataset.unread !== undefined && recount)
      recount.textContent = (recount.dataset.recount ?? '').replace(/\{(?:n|total)\}/g, '—');
  });
}

export {};
