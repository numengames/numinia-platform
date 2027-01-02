// accion-enfria: the cooldown of an action, on its button (the key and the agent verb already refuse in the same breath). Used for the dash
// (features/impulso): the bar chip on a desktop and the thumb button on a phone shade while the server's 2 s run, count the seconds left and
// say so to a screen reader (coarsely, once per half second: not every frame). No work when nothing recharges: a button that is ready is
// touched only to clear it, once. Pure DOM; the numbers come from `Action.restante` (the prediction's own cooldown).
export const ENFRIA_TOTAL_MS = 2000;

/** The text for the seconds left, one decimal («1.4»), never «0.0». */
export const segundosRestantes = (ms: number): string => (Math.max(0.1, Math.round(ms / 100) / 10)).toFixed(1);

/** Whole seconds left for the number on a bar slot (4 s, 3 s … 1 s; never «0»). */
export const segundosEnteros = (ms: number): number => Math.max(1, Math.ceil(ms / 1000));

/** The part of the cooldown still to go, 0..1 (1 = just used, 0 = ready). `total` is the longest remaining time seen for this cooldown. Pure. */
export const fraccionPendiente = (restanteMs: number, totalMs: number): number => (restanteMs <= 0 || totalMs <= 0 ? 0 : Math.min(1, restanteMs / totalMs));

/**
 * A numbered slot (`.bh`) shows the whole seconds left and a line that shortens as `--enfria` falls from 1 to 0.
 * The whole length of this cooldown is the longest time left seen since it began (the
 * page asks every 100 ms), so it needs no table of lengths: an action only has to give `Action.restante`. Nothing is touched while ready.
 * The slot's own accessible name (`data-nombre`, written when it is painted) is kept and «recharging N s» is added to it.
 */
export function pintarEnfriaHueco(b: HTMLElement, restanteMs: number, etiqueta: string, recargando: (s: string) => string): void {
  const base = b.dataset.nombre ?? etiqueta;
  if (restanteMs <= 0) {
    if (b.dataset.enfria !== undefined) {
      delete b.dataset.enfria; delete b.dataset.total; b.classList.remove("enfriando"); b.style.removeProperty("--enfria");
      b.querySelector(".espera")?.remove(); b.setAttribute("aria-label", base);
    }
    return;
  }
  const total = Math.max(Number(b.dataset.total) || 0, restanteMs); b.dataset.total = String(total);
  b.classList.add("enfriando"); b.style.setProperty("--enfria", fraccionPendiente(restanteMs, total).toFixed(3));
  let e = b.querySelector<HTMLElement>(".espera");
  if (!e) { e = document.createElement("span"); e.className = "espera"; e.setAttribute("aria-hidden", "true"); b.append(e); }
  const s = String(segundosEnteros(restanteMs)); if (e.textContent !== s) e.textContent = s;
  if (b.dataset.enfria !== s) { b.dataset.enfria = s; b.setAttribute("aria-label", `${base}. ${recargando(s)}`); }
}

/** Shade `b` while `restanteMs` > 0 (0..total). `etiqueta` is the button's name; the aria-label adds «recharging N s» in half-second steps. */
export function pintarEnfria(b: HTMLElement, restanteMs: number, etiqueta: string, recargando: (s: string) => string, totalMs = ENFRIA_TOTAL_MS): void {
  const enfria = restanteMs > 0;
  if (!enfria) {
    if (b.dataset.enfria !== undefined) {
      delete b.dataset.enfria; b.classList.remove("enfriando"); b.style.removeProperty("--enfria");
      b.querySelector(".espera")?.remove(); b.setAttribute("aria-label", etiqueta);
    }
    return;
  }
  const fraccion = Math.min(1, restanteMs / totalMs);
  b.classList.add("enfriando"); b.style.setProperty("--enfria", fraccion.toFixed(2));
  let e = b.querySelector<HTMLElement>(".espera");
  if (!e) { e = document.createElement("span"); e.className = "espera"; e.setAttribute("aria-hidden", "true"); b.append(e); }
  const s = segundosRestantes(restanteMs); if (e.textContent !== s) e.textContent = s;
  const medio = String(Math.ceil(restanteMs / 500)); // the screen reader hears it every half second at most
  if (b.dataset.enfria !== medio) { b.dataset.enfria = medio; b.setAttribute("aria-label", `${etiqueta}. ${recargando(s)}`); }
}
