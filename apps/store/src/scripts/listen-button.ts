/**
 * The button of an audio file, for Astro pages and React islands alike: it
 * fills the button, plays the file through the common bar and keeps its name.
 */
import type { SupportedLocale } from '@numinia/domain';
import { FILE_LISTEN } from '../i18n/listen';
import { createAudioSource } from '../lib/listen-audio';
import { listenDesk } from './listen-bar';
import { LISTEN_ICONS } from './listen-icons';

export interface ListenButtonOptions {
  readonly src: string;
  readonly title: string;
  readonly locale: string;
  readonly iconOnly?: boolean | undefined;
  readonly onError?: (() => void) | undefined;
}

/** Wires `button`; returns the way to undo it. */
export function bindListenButton(
  button: HTMLButtonElement,
  { src, title, locale, iconOnly = false, onError }: ListenButtonOptions,
): () => void {
  const t = FILE_LISTEN[locale as SupportedLocale] ?? FILE_LISTEN.en;
  const audio = new Audio();
  audio.preload = 'none';
  audio.src = src;
  const source = createAudioSource({
    audio,
    desk: listenDesk,
    title,
    strings: t,
    element: button,
    onError,
  });
  button.innerHTML = `<span class="sp-icon" aria-hidden="true">${LISTEN_ICONS}</span><span class="lbl"></span>`;
  button.classList.add('listen-btn');
  button.classList.toggle('listen-icon', iconOnly);
  if (iconOnly) button.dataset['ayudaLarga'] = '';
  const label = button.querySelector<HTMLElement>('.lbl');
  const render = (): void => {
    const playing = source.state() === 'playing';
    button.setAttribute('aria-pressed', String(playing));
    if (label) label.textContent = playing ? t.hearPause : t.hear;
    if (iconOnly) {
      const name = playing ? t.pause : t.play;
      button.setAttribute('aria-label', name);
      button.dataset['tip'] = name;
    }
  };
  render();
  source.subscribe(render);
  const toggle = (): void => source.toggle();
  button.addEventListener('click', toggle);
  return () => {
    button.removeEventListener('click', toggle);
    source.destroy();
  };
}
