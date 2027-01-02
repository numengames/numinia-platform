// Deferred pieces whose download has a deadline (bounded-load.ts): only the download runs inside it. Whatever has side
// effects is done here, once, by whoever receives the piece, so a late arrival builds and opens nothing.
import { boundedLoad } from "./bounded-load.ts";

/** Download the piece, then create one object from it and keep it. A failure of either step is forgotten, so the next call
 * tries again; `exhausted` = no download attempt is left. */
export function loadThenCreate<M, T>(load: () => Promise<M>, create: (m: M) => T): { get(): Promise<T>; exhausted(): boolean } {
  const chunk = boundedLoad(load);
  let made: Promise<T> | null = null;
  return {
    get: () => (made ??= chunk.get().then(create).catch((e: unknown) => { made = null; throw e; })),
    exhausted: chunk.exhausted,
  };
}

/** A panel built from a deferred piece. Requests made while it downloads share that download and only the last one acts.
 * `close` (or `still` answering false) drops the request: nothing opens later and no failure is told.
 * `tell(reload)`: the piece did not arrive; `reload` = no attempt is left. */
export function panelOnDemand<M, P extends { cerrar(): void }>(load: () => Promise<M>, create: (m: M) => P, tell: (reload: boolean) => void): { ask(use: (p: P) => void, still?: () => boolean): void; close(): void } {
  const chunk = boundedLoad(load);
  let panel: P | null = null, busy = false;
  let wanted: { use: (p: P) => void; still: () => boolean } | null = null;
  return {
    ask(use, still = () => true) {
      if (panel) { use(panel); return; }
      wanted = { use, still };
      if (busy) return;
      busy = true;
      void chunk.get().then((m) => {
        const w = wanted;
        if (w?.still()) w.use(panel ??= create(m));
      }).catch((e: unknown) => {
        console.warn(`[panel] did not open: ${(e as Error)?.message ?? e}`); // i18n-ok: developer log
        if (wanted?.still()) tell(chunk.exhausted());
      }).finally(() => { busy = false; wanted = null; });
    },
    close() { wanted = null; panel?.cerrar(); },
  };
}
