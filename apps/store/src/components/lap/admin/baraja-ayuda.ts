/**
 * The platform's one tooltip, the folded side menu's (`.tip` in shell.css), used by section heads, the list
 * bar and the cards. It shows on hover and on keyboard focus; Esc closes it.
 *  · Hung 1 cm up and to the right of the control's top right vertex, for mouse, keyboard and touch alike:
 *    it stays put, moves only as much as the window needs and never covers the control (lib/rail-tip.ts).
 *  · `data-ayuda` (bar and head): mouse and keyboard, never touch (a touch opens the link or the button).
 *    If its text changes while it shows, it is updated in place. On the list bar (icons only) a held finger
 *    shows it, and that touch no longer presses.
 *  · `data-bj-ayuda` (cards): also, the first touch shows it for a few seconds and the second takes it away.
 *  · `title` and `data-tip` (the rest of the site): shown by this same tooltip. The `title` is set aside
 *    while the mouse is on it, so the browser draws no second one, and put back on leaving.
 * The cards' triggers are not part of the button of the detail, so they never open it.
 * The folded menu keeps its own mount (RailTips.astro), drawn and placed with the same code.
 */
import { placeBubble } from '../../../lib/rail-tip';

const SEL = '[data-bj-ayuda], [data-ayuda], [data-tip], [title]:not(iframe)';
let tip: HTMLElement | null = null;
let actual: HTMLElement | null = null;
let temporizador: number | undefined;
let empujado = false;
let px = -1;
let py = -1;
/** Native titles set aside while the mouse is on them: the target's and its ancestors'. */
const apartados = new Map<Element, string>();
let descrito: string | null = null;
const texto = (el: HTMLElement): string =>
  el.dataset.bjAyuda ??
  el.dataset.ayuda ??
  el.dataset.tip ??
  (el.getAttribute('title') || apartados.get(el) || '');
const aparta = (el: Element): void => {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const t = n.getAttribute('title');
    if (!t) continue;
    apartados.set(n, t);
    n.removeAttribute('title');
  }
};
/** Leaves the current target as it was: its description and the titles set aside (a newer one wins). */
const suelta = (): void => {
  vigila.disconnect();
  if (actual) {
    if (descrito === null) actual.removeAttribute('aria-describedby');
    else actual.setAttribute('aria-describedby', descrito);
  }
  actual = null;
  for (const [n, t] of apartados) if (!n.hasAttribute('title')) n.setAttribute('title', t);
  apartados.clear();
};
const vigila = new MutationObserver(() => {
  if (actual) pinta(actual);
});

/** The target's box without any scale it wears (a sphere that grows on hover): the bubble hangs from the resting box, so mouse and keyboard agree. */
const caja = (el: HTMLElement): DOMRect => {
  const r = el.getBoundingClientRect();
  const k = el.offsetWidth > 0 ? r.width / el.offsetWidth : 1;
  if (Math.abs(k - 1) < 0.001) return r;
  const w = r.width / k;
  const h = r.height / k;
  return new DOMRect(r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
};

const nodo = (): HTMLElement => {
  if (tip) return tip;
  tip = document.createElement('div');
  tip.className = 'tip bj-ayuda';
  tip.id = 'bj-ayuda';
  tip.setAttribute('role', 'tooltip');
  tip.setAttribute('data-visible', 'false');
  document.body.append(tip);
  return tip;
};

const ocultar = (): void => {
  window.clearTimeout(temporizador);
  suelta();
  tip?.setAttribute('data-visible', 'false');
};

function pinta(el: HTMLElement): void {
  const txt = texto(el);
  if (!txt) return ocultar();
  const t = nodo();
  const yaVisible = t.getAttribute('data-visible') === 'true';
  t.textContent = txt;
  t.style.left = '0px';
  t.style.top = '0px';
  const sitio = placeBubble(
    caja(el.querySelector<HTMLElement>('[data-ayuda-ancla]') ?? el),
    { width: t.offsetWidth, height: t.offsetHeight },
    { width: document.documentElement.clientWidth, height: window.innerHeight },
  );
  t.toggleAttribute('data-abajo', sitio.below);
  t.style.left = `${Math.round(sitio.left)}px`;
  t.style.top = `${Math.round(sitio.top)}px`;
  if (!yaVisible) t.setAttribute('data-visible', 'true');
}

const mostrar = (el: HTMLElement): void => {
  if (!texto(el)) return;
  window.clearTimeout(temporizador);
  const t = nodo();
  /* The same trigger is not placed again: the tooltip stays where it came out. */
  if (actual === el && t.getAttribute('data-visible') === 'true') return;
  suelta();
  actual = el;
  descrito = el.getAttribute('aria-describedby');
  el.setAttribute('aria-describedby', descrito ? `${descrito} ${t.id}` : t.id);
  vigila.observe(el, {
    attributes: true,
    attributeFilter: ['data-ayuda', 'data-bj-ayuda', 'data-tip', 'title'],
  });
  pinta(el);
};

/* What carries `data-rail-tip` is named by RailTips. */
const disparador = (e: Event): HTMLElement | null => {
  const el =
    e.target instanceof Element ? e.target.closest<HTMLElement>(`${SEL}, [data-rail-tip]`) : null;
  return el?.dataset['railTip'] === undefined ? el : null;
};

/* A finger held on an icon of the list row names it; lifting it then does not press. */
const MANTENER_MS = 500;
let espera: number | undefined;
let mantenido = false;
let desde = { x: 0, y: 0 };
const soltarDedo = (): void => window.clearTimeout(espera);
document.addEventListener(
  'pointerdown',
  (e) => {
    soltarDedo();
    mantenido = false;
    if (e.pointerType === 'mouse' || !(e.target instanceof Element)) return;
    const el = e.target.closest<HTMLElement>('.list-toolbar [data-ayuda]');
    if (!el) return;
    desde = { x: e.clientX, y: e.clientY };
    espera = window.setTimeout(() => {
      mantenido = true;
      mostrar(el);
    }, MANTENER_MS);
  },
  true,
);
document.addEventListener('pointermove', (e) => {
  if (Math.hypot(e.clientX - desde.x, e.clientY - desde.y) > 10) soltarDedo();
});
document.addEventListener('pointercancel', soltarDedo, true);
document.addEventListener(
  'pointerup',
  () => {
    soltarDedo();
    if (mantenido) temporizador = window.setTimeout(ocultar, 1500);
  },
  true,
);
document.addEventListener('contextmenu', (e) => {
  if (mantenido) e.preventDefault();
});
window.addEventListener(
  'click',
  (e) => {
    if (!mantenido || ultimoTipo === 'mouse') return;
    mantenido = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);

let ultimoTipo = 'mouse';
let tocando = false;
document.addEventListener(
  'pointerdown',
  (e) => {
    ultimoTipo = e.pointerType;
    tocando = e.pointerType !== 'mouse';
    const el = disparador(e);
    if (!el) ocultar();
    else if (el.dataset.bjAyuda === undefined) {
      /* A press opens something (a menu, a page): the tooltip gives way, and the focus of that press does not bring it back. */
      ocultar();
      empujado = true;
      window.setTimeout(() => {
        empujado = false;
      }, 150);
    }
  },
  true,
);
document.addEventListener(
  'pointermove',
  (e) => {
    px = e.clientX;
    py = e.clientY;
  },
  { passive: true },
);
/* A trigger now speaks for something else (another sphere, another section): the tooltip follows what is in sight. */
document.addEventListener('ayuda:refrescar', () => {
  if (!actual || actual.offsetParent !== null) return;
  const bajo = px >= 0 ? document.elementFromPoint(px, py)?.closest<HTMLElement>(SEL) : null;
  ocultar();
  if (bajo) mostrar(bajo);
  else if (document.activeElement instanceof HTMLElement && document.activeElement.matches(SEL))
    mostrar(document.activeElement);
});
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = disparador(e);
  if (el) {
    mostrar(el);
    if (actual === el) aparta(el);
  } else if (actual && !actual.isConnected) ocultar();
});
document.addEventListener('pointerout', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = disparador(e);
  if (
    el &&
    !(e.relatedTarget instanceof Node && el.contains(e.relatedTarget)) &&
    !el.matches(':focus-visible')
  )
    ocultar();
});
document.addEventListener('focusin', (e) => {
  if (tocando) return;
  const el = disparador(e);
  if (el && el.dataset.bjAyuda === undefined && (empujado || !el.matches(':focus-visible'))) return;
  if (el) mostrar(el);
  else ocultar();
});
document.addEventListener('focusout', (e) => {
  if (disparador(e)) ocultar();
});
/* A held finger (`data-ayuda-larga`, icon-only buttons): shows the name, and that press does nothing. */
let larga: number | undefined;
let sostenido = false;
document.addEventListener(
  'pointerdown',
  (e) => {
    sostenido = false;
    const el = disparador(e);
    if (e.pointerType === 'mouse' || el?.dataset['ayudaLarga'] === undefined) return;
    larga = window.setTimeout(() => {
      sostenido = true;
      mostrar(el);
      temporizador = window.setTimeout(ocultar, 4000);
    }, 500);
  },
  true,
);
for (const fin of ['pointerup', 'pointercancel'])
  document.addEventListener(fin, () => window.clearTimeout(larga), true);
document.addEventListener(
  'click',
  (e) => {
    if (!sostenido) return;
    sostenido = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);
document.addEventListener('contextmenu', (e) => {
  if (disparador(e)?.dataset['ayudaLarga'] !== undefined) e.preventDefault();
});
/* Touch: the first shows it (a few seconds), the second takes it away. It never opens the detail. */
document.addEventListener('click', (e) => {
  window.setTimeout(() => {
    tocando = false;
  }, 0);
  const el = disparador(e);
  if (e.target instanceof Element && e.target.closest('[data-bj-girar]')) ocultar();
  if (!el || ultimoTipo === 'mouse' || el.dataset.bjAyuda === undefined) return;
  if (actual === el && tip?.dataset['visible'] === 'true') {
    ocultar();
    return;
  }
  mostrar(el);
  temporizador = window.setTimeout(ocultar, 4000);
});
document.addEventListener('keydown', (e) => {
  tocando = false;
  ultimoTipo = 'mouse';
  if (e.key === 'Escape') ocultar();
});
window.addEventListener(
  'scroll',
  () => {
    // Tab can scroll the focused trigger into view after focusin.
    if (actual?.matches(':focus-visible')) {
      const box = actual.getBoundingClientRect();
      if (box.bottom > 0 && box.top < innerHeight) return pinta(actual);
    }
    ocultar();
  },
  { passive: true },
);
window.addEventListener('resize', ocultar);

/** Answers the event that asked for this file, which happened before anyone here was listening. */
export const answer = (e: Event): void => {
  const el = disparador(e);
  if (!el || actual) return;
  if (e.type === 'focusin') {
    if (el.matches(':focus-visible')) mostrar(el);
    return;
  }
  if (!(e instanceof PointerEvent)) return;
  if (e.pointerType === 'mouse') {
    if (e.type !== 'pointerover' || !el.matches(':hover')) return;
    mostrar(el);
    aparta(el);
  } else if (e.type === 'click' && el.dataset.bjAyuda !== undefined) {
    mostrar(el);
    temporizador = window.setTimeout(ocultar, 4000);
  }
};
