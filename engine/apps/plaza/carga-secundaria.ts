// Secondary boot downloads of main.ts: what bounded-load.ts does not cover on its own.
import { mountWhenLoaded } from "./bounded-load.ts";

/** `pending`, or null after `ms` or if it fails: for an optional piece the boot waits for only briefly. The download goes on. */
export function waitBriefly<T>(pending: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    pending.then((v) => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(null); });
  });
}

/** `mountWhenLoaded` for a piece that is only wanted once something happens. The first call starts it; later calls ask again
 * (bounded, never mounted twice). */
export function mountOnFirstAsk<M>(name: string, load: () => Promise<M>, mount: (m: M) => unknown): () => void {
  let again: (() => boolean) | null = null;
  return () => { if (again) again(); else again = mountWhenLoaded(name, load, mount); };
}
