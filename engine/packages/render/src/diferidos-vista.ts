// The view's two late modules: the draw-call census (medidor-vivo.ts) and the top-down map (cenital.ts). Neither is part of
// what the page loads before its first draw; these keep the view's answers honest while they are on their way.
import type { crearPeticionCenso } from "./medidor-vivo.ts";
import type { crearCenital } from "./cenital.ts";

type Peticion<T> = ReturnType<typeof crearPeticionCenso<T>>;
type Cenital = ReturnType<typeof crearCenital>;

/** The census request. The walker is fetched after the first drawn frame (or by an earlier question), so a question asked
 * once it is here is answered by the next drawn frame; one asked while it is in flight is kept, not lost. */
export function censoDiferido<T>(cargar: () => Promise<Peticion<T>>) {
  let peticion: Peticion<T> | null = null, enCamino: Promise<Peticion<T>> | null = null, pedido = false, visto = false;
  const traer = () => (enCamino ??= cargar().then((p) => { peticion = p; if (pedido) p.pedir(); return p; },
    (e) => { enCamino = null; throw e; }));
  const avisar = (): void => { void traer().catch((e) => console.warn(`[censo] ${String(e)}`)); };
  return {
    traer,
    pedir(): void { if (peticion) peticion.pedir(); else { pedido = true; avisar(); } },
    trasCuadro(): void {
      if (peticion) peticion.trasCuadro();
      else if (!visto) { visto = true; avisar(); }
    },
  };
}

const ESPERA_MS = 1000, ESPERA_MAX_MS = 30_000; // after a failed map fetch: 1 s, doubling, at most 30 s

/** The map. cenital.ts comes with the first question, not with the page: until it lands there are no footprints and the
 * version is 0, so the map draws them on its next look. The looks come every 200 ms, so after a failed fetch they wait
 * before asking again (no timer: the first look after the wait fetches). `traer` (a picture asked for) does not wait. */
export function cenitalDiferido(cargar: () => Promise<Cenital>) {
  let cenital: Cenital | null = null, enCamino: Promise<Cenital> | null = null, espera = ESPERA_MS, noAntes = 0;
  const traer = () => (enCamino ??= cargar().then((c) => (cenital = c), (e) => {
    enCamino = null; noAntes = performance.now() + espera; espera = Math.min(espera * 2, ESPERA_MAX_MS); throw e;
  }));
  const pedir = (): void => { if (!cenital && !enCamino && performance.now() >= noAntes) void traer().catch((e) => console.warn(`[cenital] ${String(e)}`)); };
  return {
    traer,
    huellas: () => { pedir(); return cenital?.huellas() ?? []; },
    version: () => { pedir(); return cenital?.version() ?? 0; },
  };
}
