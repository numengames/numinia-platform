/**
 * Loads the reading player (scripts/speech-player.ts). A page with a worded
 * Listen button loads it at once; an icon button (the frame's, on every page
 * with text) loads it at the first press, so first load carries only this.
 */
let ready = false;
const load = (): Promise<void> =>
  import('./speech-player').then(() => {
    ready = true;
  });

interface SynthWindow {
  __speechSynth?: SpeechSynthesis;
}

function waitForPress(root: HTMLElement): void {
  const toggle = root.querySelector<HTMLButtonElement>('.sp-toggle');
  if (!toggle) return;
  const fake = (window as SynthWindow).__speechSynth;
  const text = document.querySelector(root.dataset['textSelector'] ?? 'article')?.textContent;
  if ((!fake && !('speechSynthesis' in window)) || !text?.trim()) {
    toggle.hidden = true;
    return;
  }
  const name = root.dataset['tListen'] ?? 'Listen';
  toggle.setAttribute('aria-label', name);
  toggle.dataset['tip'] = name;
  for (const hint of ['pointerenter', 'pointerdown', 'focus'])
    toggle.addEventListener(hint, () => void load(), { once: true });
  toggle.addEventListener(
    'click',
    () => {
      // Already here (the mouse or the focus fetched it): its own listener takes this press.
      if (ready) return;
      // Some engines only speak from a press: claim it before the download.
      if (!fake) window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
      void load().then(() => toggle.click());
    },
    { once: true },
  );
}

export function bootPlayers(): void {
  // A list's toolbar carries the screen's button: the frame's one steps aside.
  if (document.querySelector('.list-toolbar .speech-player'))
    document.querySelector('.screen-listen > .speech-player')?.remove();
  const roots = [...document.querySelectorAll<HTMLElement>('.speech-player')];
  if (roots.some((root) => root.dataset['iconOnly'] === undefined)) void load();
  else roots.forEach(waitForPress);
}
