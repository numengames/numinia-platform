// A deferred piece's stylesheet that fails to download is gone for good: Vite's preload remembers it asked and never asks
// again, so the next try would mount the piece unstyled. Wrap the piece's loader: it notes which sheet failed while it
// was loading and asks for it again before the next try. No loop: only a new call (a press) retries.
import { LOAD_TIMEOUT_MS } from "./bounded-load.ts";

/** A deadline that never keeps node (the tests) alive; in a browser there is nothing to unref. */
const alPlazo = (f: () => void): ReturnType<typeof setTimeout> => {
  const t = setTimeout(f, LOAD_TIMEOUT_MS);
  (t as { unref?(): void }).unref?.();
  return t;
};

const pidiendo = new Map<string, Promise<void>>(); // the sheets being asked again: one link each, whoever asks

function ponerHoja(href: string): Promise<void> {
  let pedida = pidiendo.get(href);
  if (!pedida) {
    pedida = new Promise<void>((bien, mal) => {
      const l = document.createElement("link"); l.rel = "stylesheet"; l.crossOrigin = ""; l.href = href;
      const fallar = (): void => { clearTimeout(plazo); pidiendo.delete(href); l.remove(); mal(new Error(`stylesheet did not load: ${href}`)); };
      const plazo = alPlazo(fallar); // a sheet that never settles must not be shared for ever
      l.onload = () => { clearTimeout(plazo); pidiendo.delete(href); bien(); };
      l.onerror = fallar;
      document.head.append(l);
    });
    pidiendo.set(href, pedida);
  }
  return pedida;
}

/** Calls may overlap (a retry while a timed-out attempt is still running): the head's error listener, one per wrapper,
 * stays while any attempt is running and younger than the deadline. Past it, only the sheets still pending keep
 * listening, on their own link, so a late failure is still noted and nothing is left on the head. */
export function conSusHojas<T>(cargar: () => Promise<T>): () => Promise<T> {
  const sinHoja = new Set<string>();
  let atentos = 0;
  const anotar = (e: Event): void => { const l = e.target; if (l instanceof HTMLLinkElement && l.rel === "stylesheet") { sinHoja.add(l.href); l.remove(); } };
  // the same function every time: a link or the head never holds it twice
  const colgar = (cabeza: HTMLHeadElement | undefined): void => {
    for (const l of Array.from(cabeza?.querySelectorAll?.<HTMLLinkElement>('link[rel="stylesheet"]') ?? [])) if (!l.sheet) l.addEventListener("error", anotar);
  };
  return async () => {
    for (const href of sinHoja) { await ponerHoja(href); sinHoja.delete(href); }
    const cabeza = globalThis.document?.head; // none under node
    cabeza?.addEventListener("error", anotar, true);
    atentos++;
    let atento = true;
    const soltar = (): void => {
      if (!atento) return;
      atento = false; clearTimeout(plazo);
      if (--atentos === 0) cabeza?.removeEventListener("error", anotar, true);
    };
    const plazo = alPlazo(() => { colgar(cabeza); soltar(); }); // again: sheets asked for since the call
    try {
      const pieza = cargar();
      colgar(cabeza); // the links the bundler's preload has just appended, and any already pending
      return await pieza;
    } finally { soltar(); }
  };
}

/** A piece and its separate look: both or nothing. Waits for both to end, so a sheet that fails last is still noted. */
export async function conSuAspecto<T>(pieza: Promise<T>, aspecto: Promise<unknown>): Promise<T> {
  const sinNode = aspecto.catch((e: { code?: string }) => { if (e?.code !== "ERR_UNKNOWN_FILE_EXTENSION") throw e; }); // node (the tests) has no CSS
  await Promise.allSettled([pieza, sinNode]);
  await sinNode;
  return pieza;
}
