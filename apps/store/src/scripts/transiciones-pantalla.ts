/**
 * The wait bar of the screen change (styles/transiciones-pantalla.css): a
 * click on a link or a form that leaves for another page marks <html
 * data-va-espera>; CSS shows the bar only after 300 ms, so a quick answer
 * never flashes it. It does not hold the navigation back: it listens, it never
 * cancels, it touches no history, location or theme (its only output is that
 * flag), and it decides after the page's own handlers: a click or a submit they
 * took over is skipped, whether they listen before this script or after it.
 *
 * Every wait is cleared: when the page comes back from the cache (back or
 * forward), on Escape (the browser's stop), and after 15 s (a download or an
 * answer that never replaces the page).
 *
 * What counts as leaving follows the browser, not the markup alone: the
 * submitter's own formaction / formmethod / formtarget win over the form's, the
 * form's properties are read from the prototype (a field named «action» or
 * «method» does not hide them), a «dialog» submit loads nothing, and only a
 * link with a fragment that points into this same document is left out.
 */
const FLAG = 'vaEspera';
const LIMIT_MS = 15000;
const html = document.documentElement;
let timer = 0;

function clear(): void {
  clearTimeout(timer);
  delete html.dataset[FLAG];
}

function start(): void {
  clearTimeout(timer);
  html.dataset[FLAG] = '';
  timer = window.setTimeout(clear, LIMIT_MS);
}

/** Start the wait once every other handler of this event has had its say. */
function startUnlessTaken(e: Event): void {
  window.setTimeout(() => {
    if (!e.defaultPrevented) start();
  }, 0);
}

/** A form's own property, read past any field that carries the same name. */
function formProp(f: HTMLFormElement, name: 'action' | 'method' | 'target'): string {
  const get = Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, name)?.get;
  return String(get?.call(f) ?? '');
}

/** Does this navigation target name this very tab? */
function inThisTab(target: string): boolean {
  const t = target.trim();
  const k = t.toLowerCase();
  if (k === '' || k === '_self') return true;
  if (k === '_top' || k === '_parent') return window.top === window;
  return t === window.name;
}

const withoutHash = (href: string): string => href.split('#')[0] ?? href;

/** Does this link/form leave for another page of the site, in this tab? */
function leaves(url: URL, target: string, form = false): boolean {
  if (url.origin !== location.origin || !inThisTab(target)) return false;
  // Only a link WITH a fragment (even an empty one) into this same document loads
  // nothing; a link to this very page without it reloads it, and a form always loads.
  return form || !(url.href.includes('#') && withoutHash(url.href) === withoutHash(location.href));
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  const a = (e.target as Element | null)?.closest?.('a[href]');
  if (!(a instanceof HTMLAnchorElement) || a.hasAttribute('download')) return;
  if (leaves(new URL(a.href, location.href), a.getAttribute('target') ?? '')) startUnlessTaken(e);
});

document.addEventListener('submit', (e) => {
  if (e.defaultPrevented) return;
  const f = e.target;
  if (!(f instanceof HTMLFormElement)) return;
  const s = e.submitter as HTMLButtonElement | HTMLInputElement | null;
  // The submitter's own attribute wins, but its formAction / formMethod getters do NOT fall back to the
  // form's: an absent formaction reads as this document's URL, an absent formmethod as ''. So ask
  // the attribute first, and read the form's own property only when the button has none.
  const method = s?.hasAttribute('formmethod') ? s.formMethod : formProp(f, 'method');
  if (method === 'dialog') return;
  const action =
    (s?.hasAttribute('formaction') ? s.formAction : formProp(f, 'action')) || location.href;
  const target = s?.hasAttribute('formtarget') ? s.formTarget : formProp(f, 'target');
  if (leaves(new URL(action, location.href), target, true)) startUnlessTaken(e);
});

if (html.hasAttribute('data-va-platform')) {
  addEventListener('pagehide', clear);
  addEventListener('hashchange', clear);
  addEventListener('popstate', clear);
}
addEventListener('pageshow', clear);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') clear();
});

export {};
