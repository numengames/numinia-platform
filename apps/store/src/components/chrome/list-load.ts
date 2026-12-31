import { aguantaRestante } from '../../lib/esqueleto';

type Read = (url: string, init?: RequestInit) => Promise<Response>;
// Rebinding the same list on a search change must not bypass Retry-After.
const deadlines = new WeakMap<HTMLElement, number>();

// The result is committed only by the active attempt, including after body parsing.
export function bindListLoad<T>(
  root: HTMLElement,
  read: (request: Read) => Promise<T>,
  commit: (value: T) => void,
  denied: () => void,
  delay = 0,
) {
  const button = root.querySelector('button')!;
  const status = root.querySelector<HTMLElement>('[role=status]')!;
  const shape = root.querySelector<HTMLElement>('[data-reserve]')!;
  let active: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let until = deadlines.get(root) ?? 0;
  const paint = (state: string) => {
    root.dataset.listLoad = state;
    const busy = state === 'loading';
    shape.setAttribute('aria-busy', String(busy));
    status.textContent = root.dataset[state]!;
    button.textContent = busy ? root.dataset.cancel! : root.dataset.retry!;
    button.dataset.metric = `${root.dataset.metricPrefix}-${busy ? 'cancel' : 'retry'}`;
    button.setAttribute('aria-disabled', String(until > Date.now()));
  };
  function stop() {
    clearTimeout(timer);
    active?.abort();
    active = undefined;
  }
  function unlock() {
    const remaining = until - Date.now();
    if (remaining > 0) timer = setTimeout(unlock, Math.min(remaining, 60000));
    else paint('available');
  }
  function start(pause: number) {
    const controller = new AbortController();
    active = controller;
    const { signal } = controller;
    paint('loading');
    const started = performance.now();
    timer = setTimeout(async () => {
      timer = setTimeout(() => {
        stop();
        paint('timeout');
      }, 15000);
      let issue = 'failed';
      try {
        const value = await read(async (url, init) => {
          const response = await fetch(url, { ...init, signal });
          signal.throwIfAborted();
          if (!response.ok) {
            if ([401, 403].includes(response.status)) issue = 'denied';
            if (response.status === 503 && root.dataset.unbound) issue = 'unbound';
            const retry = response.headers.get('Retry-After');
            if (response.status === 429 || (response.status === 503 && retry)) {
              const deadline =
                retry && /^\d+$/.test(retry)
                  ? Date.now() + Number(retry) * 1000
                  : Date.parse(retry ?? '');
              until = Number.isFinite(deadline) ? deadline : Date.now() + 3000;
              deadlines.set(root, until);
              issue = 'limited';
            }
            throw new Error(issue);
          }
          return response;
        });
        if (signal.aborted) return;
        clearTimeout(timer);
        const finish = () => {
          if (signal.aborted) return;
          const focus = document.activeElement === button;
          active = undefined;
          commit(value);
          if (focus)
            requestAnimationFrame(() => {
              if (document.activeElement === document.body || document.activeElement === button)
                document.getElementById(root.dataset.focus!)?.focus();
            });
        };
        const remaining = aguantaRestante(performance.now() - started);
        if (remaining) timer = setTimeout(finish, remaining);
        else finish();
      } catch {
        if (signal.aborted) return;
        stop();
        if (issue === 'denied') return denied();
        paint(issue);
        if (issue === 'limited') unlock();
      }
    }, pause);
  }
  function act() {
    if (active) {
      stop();
      paint('cancelled');
    } else if (Date.now() >= until) start(0);
  }
  function leave() {
    if (active) {
      stop();
      paint('cancelled');
    }
  }
  window.addEventListener('pagehide', leave);
  button.addEventListener('click', act);
  button.disabled = false;
  if (until > Date.now()) {
    paint('limited');
    unlock();
  } else start(delay);
  return () => {
    stop();
    window.removeEventListener('pagehide', leave);
    button.removeEventListener('click', act);
  };
}
