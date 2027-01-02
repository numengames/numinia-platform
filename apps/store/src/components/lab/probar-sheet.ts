import { applyDataStyle } from '../../scripts/data-style';
import { minuteOf } from './probar-datos';

/**
 * One open test in the browser. Choosing a mark, a moment of the list or a screen takes the picture or the video, the
 * voice and the words to that second; playing moves them along. The moment on screen can be copied as
 * an address («&t=» seconds) that opens the test there. While the test is still being closed
 * the page is asked for again and only the parts that changed are swapped, so what is playing goes on.
 */
const EVERY = 10_000;
/** A line said this long (seconds) after a moment still belongs to it. */
const LEAD = 5;

const secondOf = (node: HTMLElement, name: 'at' | 'line'): number | null => {
  const value = node.dataset[name];
  return value === undefined || value === '' ? null : Number(value);
};
const startOf = (media: HTMLMediaElement): number => Number(media.dataset['from'] ?? 0);

export function mountSheet(): void {
  const found = document.querySelector<HTMLElement>('[data-test-sheet]');
  if (!found) return;
  const root: HTMLElement = found;
  const all = (selector: string): HTMLElement[] => [
    ...root.querySelectorAll<HTMLElement>(selector),
  ];
  const find = <T extends Element = HTMLElement>(selector: string): T | null =>
    root.querySelector<T>(selector);
  /** The voice leads; a test without it is led by its video. */
  const lead = (): HTMLMediaElement | null =>
    find<HTMLMediaElement>('audio') ?? find<HTMLVideoElement>('video');
  let chosen: string | null = null;
  let now = 0;

  function follow(jumped: boolean): void {
    const clock = find('[data-now]');
    if (clock) clock.textContent = minuteOf(now) ?? '';
    const head = find('[data-head]');
    const total = Number(find('[data-total]')?.dataset['total']);
    if (head && total > 0) head.style.left = `${Math.min(1, now / total) * 100}%`;
    const video = find<HTMLVideoElement>('video');
    if (video && video !== lead()) {
      const at = Math.max(0, now - startOf(video));
      if (jumped || Math.abs(video.currentTime - at) > 0.5) video.currentTime = at;
    }
    const screens = all('[data-screen]');
    const screen =
      screens.filter((one) => (secondOf(one, 'at') ?? 0) <= now + 0.5).at(-1) ?? screens[0];
    for (const one of screens) one.setAttribute('aria-pressed', String(one === screen));
    const picture = find<HTMLImageElement>('[data-picture]');
    const source = screen?.dataset['screen'];
    if (picture && source && picture.getAttribute('src') !== source) {
      picture.src = source;
      picture.alt = screen?.dataset['name'] ?? '';
      picture.hidden = false;
      const caption = find('[data-caption]');
      if (caption) caption.textContent = picture.alt;
    }
    const clicks = all('[data-click]');
    const click = clicks.filter((one) => Math.abs((secondOf(one, 'at') ?? 0) - now) <= 1.5).at(-1);
    for (const one of clicks) one.setAttribute('aria-pressed', String(one === click));
    const pointer = find('[data-pointer]');
    if (pointer) {
      const x = click?.dataset['x'];
      const y = click?.dataset['y'];
      pointer.hidden = !x || !y;
      if (x && y) {
        pointer.style.left = `${Number(x) * 100}%`;
        pointer.style.top = `${Number(y) * 100}%`;
      }
    }
    const line = all('[data-line]')
      .filter((one) => {
        const at = secondOf(one, 'line');
        return at !== null && at <= now + LEAD;
      })
      .at(-1);
    const quote = find('[data-quote]');
    if (quote) {
      quote.textContent = line?.querySelector('p')?.textContent ?? '';
      quote.hidden = !line;
    }
  }

  function seek(seconds: number): void {
    now = seconds;
    const media = lead();
    if (media) {
      const move = (): void => {
        media.currentTime = Math.max(0, now - startOf(media));
      };
      if (media.readyState > 0) move();
      else media.addEventListener('loadedmetadata', move, { once: true });
    }
    follow(true);
  }

  async function copy(): Promise<void> {
    const address = new URL(location.href);
    address.searchParams.set('t', String(Math.floor(now)));
    const state = find('[data-copy-state]');
    let ok = true;
    try {
      await navigator.clipboard.writeText(address.href);
    } catch {
      ok = false;
    }
    if (state) state.textContent = state.dataset[ok ? 'done' : 'failed'] ?? '';
  }

  /** The pressed learning and what to check about it. */
  function mark(): void {
    let words = '';
    for (const one of all('[data-event]')) {
      const pressed = one.dataset['said'] === chosen;
      one.setAttribute('aria-pressed', String(pressed));
      if (pressed) words ||= one.dataset['check'] ?? '';
    }
    const box = find('[data-check-box]');
    if (box) box.hidden = words === '';
    const slot = find('[data-check-text]');
    if (slot) slot.textContent = words;
  }

  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLElement>('[data-event], [data-screen], [data-click]');
    if (button) {
      if (button.dataset['said'] !== undefined) {
        chosen = button.dataset['said'] ?? null;
        mark();
      }
      const at = secondOf(button, 'at');
      if (at !== null) seek(at);
    } else if (target?.closest('[data-copy]')) {
      void copy();
    } else if (target?.closest('[data-media-retry]')) {
      for (const media of all('audio, video')) (media as HTMLMediaElement).load();
      find('[data-picture]')?.removeAttribute('src');
      const error = find('[data-media-error]');
      if (error) error.hidden = true;
      follow(true);
    }
  });

  // Media events do not bubble: they are caught on the way down.
  root.addEventListener(
    'error',
    () => {
      const error = find('[data-media-error]');
      if (error) error.hidden = false;
    },
    true,
  );
  for (const type of ['timeupdate', 'seeked', 'play', 'pause']) {
    root.addEventListener(
      type,
      (event) => {
        const media = event.target;
        const voice = lead();
        if (!(media instanceof HTMLMediaElement) || voice === null) return;
        if (media !== voice) {
          // The video's own controls drive the voice too.
          if (type === 'play') void voice.play().catch(() => undefined);
          else if (type === 'pause' && !media.ended) voice.pause();
          else if (type === 'seeked' && media.currentTime > 0) {
            const at = media.currentTime + startOf(media) - startOf(voice);
            if (Math.abs(voice.currentTime - at) > 1) voice.currentTime = Math.max(0, at);
          }
          return;
        }
        const video = find<HTMLVideoElement>('video');
        if (type === 'timeupdate' || type === 'seeked') {
          // A player nobody has moved says second 0: the chosen moment stays.
          if (media.paused && media.currentTime === 0) return;
          now = media.currentTime + startOf(media);
          follow(false);
        } else if (video && video !== media) {
          if (type === 'play') void video.play().catch(() => undefined);
          else video.pause();
        }
      },
      true,
    );
  }

  /** Swaps the parts that changed. The players already on the page are left alone. */
  function take(fresh: HTMLElement): void {
    for (const part of fresh.querySelectorAll<HTMLElement>('[data-part]')) {
      const name = part.dataset['part'];
      const old = find(`[data-part="${name}"]`);
      if (!old) continue;
      if (name === 'media') {
        const arrived = ['video', 'audio'].some(
          (tag) => part.querySelector(tag) && !old.querySelector(tag),
        );
        if (arrived) old.replaceWith(part);
        continue;
      }
      // What choosing changed is not a change of the document.
      const plain = (node: HTMLElement): string =>
        node.innerHTML.replaceAll('aria-pressed="true"', 'aria-pressed="false"');
      if (plain(old) === plain(part)) continue;
      const details = part.querySelector('details');
      if (details) details.open = old.querySelector('details')?.open === true;
      old.replaceWith(part);
    }
    root.dataset['phase'] = fresh.dataset['phase'] ?? '';
    // A swapped part brings its computed values as data (the CSP refuses style attributes).
    applyDataStyle(root);
    mark();
    follow(false);
  }

  async function refresh(): Promise<void> {
    let phase = 'processing';
    if (!document.hidden) {
      let fresh: HTMLElement | null = null;
      try {
        const answer = await fetch(location.href, { cache: 'no-store' });
        if (answer.ok) {
          const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
          fresh = page.querySelector<HTMLElement>('[data-test-sheet]');
        }
      } catch {
        fresh = null;
      }
      const stale = find('[data-stale]');
      if (stale) stale.hidden = fresh !== null;
      if (fresh) {
        take(fresh);
        phase = fresh.dataset['phase'] ?? phase;
      }
    }
    // A failed answer is asked again; a closed or failed analysis is not asked about any more.
    if (phase === 'processing') setTimeout(() => void refresh(), EVERY);
  }

  const asked = Number(new URLSearchParams(location.search).get('t') ?? '');
  if (asked > 0) seek(asked);
  else follow(false);
  if (root.dataset['phase'] === 'processing') setTimeout(() => void refresh(), EVERY);
}
