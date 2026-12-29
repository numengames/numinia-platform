/**
 * Fetches a tooltip's code the first time a pointer or the keyboard reaches the page, so a page that is only
 * read never pays for it. The last event seen while it travelled is handed over, and that one is answered too.
 */
const SIGNS = ['pointerover', 'pointerdown', 'focusin', 'click'] as const;

export function onFirstSign(load: () => Promise<{ answer: (event: Event) => void }>): void {
  let last: Event | undefined;
  const ask = (event: Event): void => {
    const first = !last;
    last = event;
    if (!first) return;
    void load().then(({ answer }) => {
      for (const sign of SIGNS) document.removeEventListener(sign, ask, true);
      if (last) answer(last);
    });
  };
  for (const sign of SIGNS) document.addEventListener(sign, ask, true);
}
