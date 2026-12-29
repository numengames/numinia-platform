/**
 * Coming back from a detail: the list's history entry remembers which control
 * was opened and how far the reader had scrolled, and `pageshow` puts both
 * back. It lives on that entry only, never on a shared link or in storage.
 */
interface Origin {
  readonly id: string;
  readonly y: number;
}

export interface ListReturn {
  /** Names the control a click opens; null when it opens nothing to come back from. */
  idOf: (target: Element) => string | null;
  /** The control with that name, or null while the list does not show it yet. */
  find: (id: string) => HTMLElement | null | undefined;
  /** Document events that say late entries arrived and may have moved the list. */
  changes: readonly string[];
}

export function keepListReturn(root: Node, { idOf, find, changes }: ListReturn): void {
  root.addEventListener('click', (event) => {
    const { ctrlKey, metaKey, shiftKey, altKey, target } = event as MouseEvent;
    if (ctrlKey || metaKey || shiftKey || altKey || !(target instanceof Element)) return;
    const id = idOf(target);
    if (id === null) return;
    try {
      history.replaceState({ ...history.state, listReturn: { id, y: scrollY } }, '');
    } catch {
      // Native navigation still works when history writes are restricted.
    }
  });
  window.addEventListener('pageshow', () => {
    const origin = (history.state as { listReturn?: Origin } | null)?.listReturn;
    if (!origin || !Number.isFinite(origin.y)) return;
    try {
      const state = { ...history.state };
      delete state.listReturn;
      history.replaceState(state, '');
    } catch {
      // Restoring focus does not require permission to update history.
    }
    const stop = new AbortController();
    const { signal } = stop;
    // Late entries can arrive after pageshow and move the list.
    // Never steal focus after the person resumes interacting with it.
    const restore = (): void => {
      if (signal.aborted) return;
      const control = find(origin.id);
      if (!control?.getClientRects().length) return;
      control.focus({ preventScroll: true });
      window.scrollTo({ top: origin.y, behavior: 'instant' });
    };
    for (const type of ['pointerdown', 'keydown', 'wheel', 'pagehide']) {
      window.addEventListener(type, () => stop.abort(), { signal, capture: true, passive: true });
    }
    for (const type of changes) {
      document.addEventListener(type, () => requestAnimationFrame(restore), { signal });
    }
    requestAnimationFrame(restore);
  });
}
