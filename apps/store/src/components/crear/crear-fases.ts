/** The line under a «create» page's title: it follows the conversation (telling, being heard, reviewing). */
for (const root of document.querySelectorAll<HTMLElement>('[data-crear]')) {
  const lead = root.querySelector<HTMLElement>('[data-crear-lead]');
  const talk = root.querySelector<HTMLElement>('[data-conversacion]');
  const review = talk?.querySelector<HTMLElement>('[data-conv-review]');
  if (!lead || !talk || !review) continue;
  const follow = (): void => {
    const phase = !review.hidden
      ? 'review'
      : talk.querySelector('[data-listening]')
        ? 'hearing'
        : 'start';
    const text = lead.dataset[phase] ?? '';
    if (lead.textContent !== text) lead.textContent = text;
  };
  new MutationObserver(follow).observe(talk, {
    subtree: true,
    attributeFilter: ['data-listening', 'hidden'],
  });
}
