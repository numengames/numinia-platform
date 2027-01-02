// impulso — client part: how the page asks for a dash and how it shows one. The dash rides in the page's own input (BTN_IMPULSO, with the
// heading in the stick axes), so the page's prediction does the dash too and lands where the server does: `pedir()` (the key, the button,
// the bar) latches the request, the page's tick takes it (`tomar()`), sends it with the input and, after the prediction step, hands the
// before and after to `tras()`, which draws the trail or says there was no room. The cooldown is the simulation's (the page reads it from
// its prediction through `restante`). `impulsar()` is the way without a page: the intent, for a client that sends no inputs of its own.
// The server tells everyone within 40 m (`impulsa`, from → to) so their pages draw the trail of someone else's dash.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi } from "../../packages/feature/src/index.ts";
import { impulso, IMPULSO_M, ENFRIAMIENTO_S, RETRASO_AJENO_MS } from "./feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

type Res = { ok: true } | { ok: false; why: string };
export type Rumbo = readonly [number, number];
type Punto = { x: number; y: number; z: number; imp?: number };
type Tramo = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };
const TICK_MS = 50;

/** One per page (tests make one per client). */
export function crearImpulsoCliente() {
  let api: ClientApi | null = null;
  let pendiente: Rumbo | null = null;
  let dibujados = 0;   // own dashes already drawn from the prediction: the server's echo of them is not drawn again
  const oyentes: ((quien: number, dx: number, dz: number, aire: boolean) => void)[] = [];
  const tramos: ((quien: number, t: Tramo, retrasoMs: number, quieto: boolean) => void)[] = []; // the page's glide of the drawn body (render/impulso-deslizar.ts)
  const avisarTramo = (quien: number, t: Tramo, retrasoMs: number, quieto: boolean): void => { for (const fn of tramos) { try { fn(quien, t, retrasoMs, quieto); } catch { /* a listener must not stop the rest */ } } };
  const dir = (x0: number, z0: number, x1: number, z1: number): [number, number] => { const l = Math.hypot(x1 - x0, z1 - z0) || 1; return [Math.round(((x1 - x0) / l) * 127), Math.round(((z1 - z0) / l) * 127)]; };
  const decir = (text: string) => api?.view.announce?.({ feature: "impulso", event: "rechazado", text, sound: "error", importance: 1 });
  const pagina = {
    /** Set by the page: the direction to dash now, in world axes (-127..127), or null when it knows none. */
    rumbo: null as null | (() => Rumbo | null),
    /** Set by the page: the dash cooldown the prediction has left, in ticks (0 = ready). */
    restante: null as null | (() => number),
    /** Milliseconds of cooldown left (0 = ready), for the button's shade and its «recharging» text. */
    restanteMs(): number { return Math.max(0, Math.round(pagina.restante?.() ?? 0)) * TICK_MS; },
    /** The page's way (key, button, bar): ask for a dash that way (default: `rumbo()`). It is sent with the next input. Refused (and said) with no direction or in cooldown. */
    pedir(r: Rumbo | null = pagina.rumbo?.() ?? null): Res {
      if (!r || (r[0] === 0 && r[1] === 0)) { const why = tx("No direction to dash: move first.", "Sin dirección para el impulso: muévete primero."); decir(why); return { ok: false, why }; }
      const ms = pagina.restanteMs(), seg = (ms / 1000).toFixed(1);
      if (ms > 0) { decir(tx(`Not yet: the dash is recharging (${seg} s).`, `Aún no: el impulso se recarga (${seg} s).`)); return { ok: false, why: tx(`The dash is recharging (${seg} s).`, `El impulso se recarga (${seg} s).`) }; }
      pendiente = [Math.max(-127, Math.min(127, Math.round(r[0]))), Math.max(-127, Math.min(127, Math.round(r[1])))];
      return { ok: true };
    },
    /** The page's tick: the heading asked since the last tick (once), or null. Send it with BTN_IMPULSO in the input, the heading in the stick axes. */
    tomar(): Rumbo | null { const r = pendiente; pendiente = null; return r; },
    /** The page, after the prediction step that carried a dash: where the body was and is (metres; `imp` = the cooldown ticks). Draws the trail, or says there was no room. */
    tras(antes: Punto, despues: Punto): void {
      if ((despues.imp ?? 0) > 0 && (antes.imp ?? 0) === 0) {
        dibujados++;
        const quieto = api?.view.movimientoReducido?.();
        api?.view.estela?.({ x0: antes.x, y0: antes.y, z0: antes.z, x1: despues.x, y1: despues.y, z1: despues.z, quieto });
        avisarTramo(api?.self() ?? -1, { x0: antes.x, y0: antes.y, z0: antes.z, x1: despues.x, y1: despues.y, z1: despues.z }, 0, !!quieto);
        const [dx, dz] = dir(antes.x, antes.z, despues.x, despues.z);
        for (const fn of oyentes) { try { fn(api?.self() ?? -1, dx, dz, false); } catch { /* a listener must not stop the rest */ } }
      } else decir(tx("No room ahead for the dash: a wall, an edge or no ground.", "No hay sitio delante para el impulso: pared, borde o sin suelo."));
    },
    /** The way without a page's input stream (an agent, a headless client): the intent. The server does it (or says why not). */
    impulsar(r: Rumbo | null = pagina.rumbo?.() ?? null): Res {
      if (!r || (r[0] === 0 && r[1] === 0)) return { ok: false, why: tx("No direction to dash: move first.", "Sin dirección para el impulso: muévete primero.") };
      const dx = Math.max(-127, Math.min(127, Math.round(r[0]))), dz = Math.max(-127, Math.min(127, Math.round(r[1])));
      return api?.send("impulso", { dx, dz }) ?? { ok: false as const, why: tx("the page has not started yet", "la página aún no ha arrancado") };
    },
    /** Someone near (or you) dashed: who and the heading it took (-127..127). */
    alImpulsar(fn: (quien: number, dx: number, dz: number, aire: boolean) => void): void { oyentes.push(fn); },
    /** The same dash, as the way it went (metres): who, from where to where, how long to wait before it is drawn (others are drawn late) and «reduce motion». The page spreads the drawn body over it. */
    alTramo(fn: (quien: number, t: Tramo, retrasoMs: number, quieto: boolean) => void): void { tramos.push(fn); },
  };
  const part = clientPart(impulso, (a) => {
    api = a;
    a.on("impulsa", (m) => {
      const quien = Number(m.quien);
      if (quien === a.self() && dibujados > 0) { dibujados--; return; } // the prediction drew it, this page, when it was pressed
      const x0 = Number(m.x0) / 10, y0 = Number(m.y0) / 10, z0 = Number(m.z0) / 10, x1 = Number(m.x1) / 10, y1 = Number(m.y1) / 10, z1 = Number(m.z1) / 10;
      // someone else's body is drawn 150 ms in the past: its trail (and its glide) start a moment after the event, with it. Yours (an agent's intent) is not
      const retrasoMs = quien === a.self() ? 0 : RETRASO_AJENO_MS, quieto = a.view.movimientoReducido?.();
      a.view.estela?.({ x0, y0, z0, x1, y1, z1, quieto, retrasoMs });
      avisarTramo(quien, { x0, y0, z0, x1, y1, z1 }, retrasoMs, !!quieto);
      const [dx, dz] = dir(x0, z0, x1, z1);
      for (const fn of oyentes) { try { fn(quien, dx, dz, false); } catch { /* a listener must not stop the rest */ } }
    });
    a.action({
      id: "impulso", get label() { return tx("Dash", "Impulso"); },
      get description() { return tx(`Dash ${IMPULSO_M} m the way you head, instantly`, `Te desplazas ${IMPULSO_M} m hacia donde vas, al instante`); },
      get describe() { return tx(`Dash ${IMPULSO_M} m the way you are heading, instantly (T); ${ENFRIAMIENTO_S} s to recharge`, `Desplázate ${IMPULSO_M} m hacia donde vas, al instante (T); ${ENFRIAMIENTO_S} s de espera`); },
      run: () => { pagina.pedir(); },
      restante: () => pagina.restanteMs(),
    });
  });
  return { part, impulso: pagina };
}

const pagina = crearImpulsoCliente();
export const impulsoDePagina = pagina.impulso;
export default pagina.part;
