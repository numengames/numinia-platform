// A piece that is downloaded the first time it is needed (a dynamic import): at most `max` attempts per page. A success is kept,
// a failure is forgotten so the next call asks again, and callers that arrive while one is in flight share it. Retries only happen
// when a caller asks: nothing here waits or loops on its own.
// An attempt that has not settled after LOAD_TIMEOUT_MS is a failure. An import cannot be aborted: it goes on, and whatever it
// brings later is ignored (so `load` should only download; side effects belong to whoever receives the piece).
export const LOAD_TIMEOUT_MS = 30_000;

function withDeadline<T>(load: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${LOAD_TIMEOUT_MS} ms`)), LOAD_TIMEOUT_MS);
    const fail = (e: unknown): void => { clearTimeout(timer); reject(e); };
    try { load().then((v) => { clearTimeout(timer); resolve(v); }, fail); } catch (e) { fail(e); }
  });
}

export function boundedLoad<T>(load: () => Promise<T>, max = 3): { get(): Promise<T>; exhausted(): boolean } {
  let pending: Promise<T> | null = null, failures = 0, last: unknown;
  const exhausted = (): boolean => failures >= max;
  return {
    get() {
      if (pending) return pending;
      if (exhausted()) return Promise.reject(last);
      return (pending = withDeadline(load).catch((e: unknown) => { pending = null; failures++; last = e; throw e; }));
    },
    exhausted,
  };
}

/** A piece nobody asks for again (mounted after the first frame): download it now and mount it once. Only a failed
 * download is retried, after each of `delays` (so delays.length + 1 attempts); an error inside `mount` is logged and not
 * repeated. The returned function asks at once (a person pressed something); false = every attempt is spent. */
export function mountWhenLoaded<M>(name: string, load: () => Promise<M>, mount: (m: M) => unknown, delays = [2_000, 8_000]): () => boolean {
  const chunk = boundedLoad(load, delays.length + 1);
  let busy = false, done = false, failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ask = (): boolean => {
    if (done || busy) return true;
    if (chunk.exhausted()) return false;
    busy = true;
    clearTimeout(timer);
    // `done` is set before `mount` runs, so a slow or failing mount is never started twice
    void chunk.get().then((m) => { done = true; return mount(m); }, (e: unknown) => {
      console.warn(`[${name}] did not load: ${(e as Error)?.message ?? e}`);
      if (!chunk.exhausted()) timer = setTimeout(ask, delays[failures++]);
    }).catch((e: unknown) => console.warn(`[${name}] did not mount`, e)).finally(() => { busy = false; });
    return true;
  };
  ask();
  return ask;
}

/** A deferred page piece that is mounted once. Only a failed download is asked for again (on the next call, at most three
 * times, each failure logged); an error inside `mount` is logged and not repeated. Never rejects: null when there is no piece. */
export function onDemand<M, T>(name: string, load: () => Promise<M>, mount: (m: M) => T): () => Promise<T | null> {
  const chunk = boundedLoad(load);
  let run: Promise<T | null> | null = null;
  return () => (run ??= chunk.get().then(mount, (e: unknown) => {
    console.warn(`[${name}] did not load: ${(e as Error)?.message ?? e}`);
    if (!chunk.exhausted()) run = null;
    return null;
  }).catch((e: unknown) => {
    console.warn(`[${name}] did not mount`, e);
    return null;
  }));
}
