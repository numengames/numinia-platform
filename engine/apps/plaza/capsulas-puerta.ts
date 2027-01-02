// capsulas — the door (CAP1): it keeps the «Capsules» row of the Features window (who may flip it, whether it is on) and, the first time the world says
// the capsules are on, asks for the box (capsulas.ts: the panel, the arc and the puff), a chunk that a world with the piece off never fetches. It lives
// in the small chunk fetched with the Entorno panel (capsulas-fila.ts), so the first load carries none of it. The piece itself is the server's
// (features/capsulas): the page hears its events through the runtime's `tap`, so there is no client part and no copy of the declaration in the first load.
import type { Msg } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { LOAD_TIMEOUT_MS } from "./bounded-load.ts";
import { anunciar } from "./paneles.ts";

export const RETRY_DELAYS_MS = [2_000, 8_000], MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

type Res = { ok: true } | { ok: false; why: string };
/** What the door needs of the page's runtime (`session.features`). */
export type Rt = { tap(fn: (feature: string, event: string, msg: Msg) => void): void; send(feature: string, intent: string, msg: Msg): Res };

/** `cargar` only downloads the box and may be asked again; `montar` starts it, at most once per page. */
export function montarCapsulasPuerta<M>(rt: Rt, cargar: () => Promise<M>, montar: (m: M) => unknown = () => {}) {
  const estado = { puede: false, ultimoRechazo: "" };
  let encendido = false, loading = false, loaded = false, failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  // A slow download is only announced; a failed one is retried after RETRY_DELAYS_MS, MAX_ATTEMPTS per page in all.
  // A failed mount is never retried: it may have left its panel half built, and a second run would duplicate it.
  const load = (): void => {
    clearTimeout(retry);
    if (!encendido || loading || loaded || failures >= MAX_ATTEMPTS) return;
    loading = true;
    const slow = setTimeout(() => anunciar(tx("The capsule box is taking too long to load; you can reload the page", "La caja de cápsulas está tardando demasiado en cargar; puedes recargar la página")), LOAD_TIMEOUT_MS);
    const settled = (): void => { clearTimeout(slow); loading = false; };
    const failed = (e: unknown): void => {
      settled(); failures++;
      console.warn(`[capsules] did not load: ${(e as Error)?.message ?? e}`); // i18n-ok: developer log
      if (failures >= MAX_ATTEMPTS) anunciar(tx("The capsule box could not load; reload the page", "La caja de cápsulas no se ha podido cargar; recarga la página"));
      else if (encendido) retry = setTimeout(load, RETRY_DELAYS_MS[failures - 1]);
    };
    const arrived = (m: M): void => {
      settled(); loaded = true; // before `montar`: whatever it does, it is not started again
      try { montar(m); } catch (e) {
        console.warn("[capsules] did not mount", e); // i18n-ok: developer log
        anunciar(tx("The capsule box could not start; reload the page", "La caja de cápsulas no se ha podido iniciar; recarga la página"));
      }
    };
    try { cargar().then(arrived, failed); } catch (e) { failed(e); }
  };
  rt.tap((f, e, m) => {
    if (f !== "capsulas") return;
    if (e === "permiso") estado.puede = m.encender === true;
    else if (e === "rechazado" && m.interruptor === true) estado.ultimoRechazo = String(m.motivo);
    else if (e === "encendido") { encendido = m.activa === true; load(); } // on: ask now (if attempts are left); off: drop the waiting retry
  });
  return { estado, activa: (): boolean => encendido, poner: (activa: boolean): Res => rt.send("capsulas", "encender", { activa }) };
}
