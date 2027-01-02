// voltereta — client part (DSH1). The page does not roll: the server pushes the body. This part keeps what the page needs: whether the roll is on in
// this world (the server's state entry «mundo»), the switch row of the Features window (it only asks; the server checks who may), the page's way
// to ask (`pedir`: key, bar, button; it sends only the heading) and the clip: when the server says someone near rolled (`rueda`) the avatar plays
// the house «rodar» clip once (with «reduce motion» the body just goes: no clip). The cooldown the page shows is its own copy of the server's.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { CLAVE, CLIP_VOLTERETA, CLIP_VOLTERETA_S, ENFRIAMIENTO_S, VOLTERETA_M, voltereta as decl } from "./feature.ts";

type Res = { ok: true } | { ok: false; why: string };
export type Rumbo = readonly [number, number];
const SIN = (): Res => ({ ok: false, why: tx("the roll is not on this server", "la voltereta no está en este servidor") });
/** The move the avatar plays: the hand-made «voltereta» clip, once (activos/animaciones/voltereta.vrma: a tucked forward turn in place, ROD1; the old «rodar» stays
 * the wheel's «Rodar»). `sujeto`: the roll itself moves the body, and a body in
 * motion would end any other move at once (the page sees a run): this one is held for its short time whatever the body does (DSH2). */
export const MOV_VOLTERETA = { id: "voltereta", clips: [CLIP_VOLTERETA], modo: "una", hastaS: CLIP_VOLTERETA_S, viva: true, sujeto: true } as const;
const MOV = MOV_VOLTERETA;

export function crearCliente(reloj: () => number = () => performance.now()) {
  let A: ClientApi | null = null, hasta = 0;
  const estado = { puede: false, ultimoRechazo: "" };
  const oyentes = new Set<() => void>();
  const alPedirFns: ((dx: number, dz: number) => void)[] = [];
  let jugadas = 0; // own rolls whose clip this page already played when it was asked: the server's echo of them does not play it again (DSH3)
  const interruptor = {
    estado,
    /** Is the roll on in this world now (the server's entry exists and says so)? */
    activa: (): boolean => (A ? A.state.get(CLAVE)?.activa === true : false),
    poner: (activa: boolean): Res => (A ? A.send("encender", { activa }) : SIN()),
    alCambiar: (fn: () => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };
  const pagina = {
    /** Set by the page: the heading to roll now, in world axes (-127..127), or null when it knows none. */
    rumbo: null as null | (() => Rumbo | null),
    /** Milliseconds of cooldown left (0 = ready), for the button's shade. */
    restanteMs: (): number => Math.max(0, Math.round(hasta - reloj())),
    /** Ask for a roll (default heading: `rumbo()`). The server decides and says why not; here only what is plain is refused at once. */
    pedir(r: Rumbo | null = pagina.rumbo?.() ?? null): Res {
      if (!A || !interruptor.activa()) return SIN();
      if (!r || (r[0] === 0 && r[1] === 0)) return { ok: false, why: tx("No direction to roll: move first.", "Sin dirección para la voltereta: muévete primero.") };
      if (pagina.restanteMs() > 0) return { ok: false, why: tx("Not yet: the roll is recharging.", "Aún no: la voltereta se recarga.") };
      const res = A.send("voltereta", { dx: Math.max(-127, Math.min(127, Math.round(r[0]))), dz: Math.max(-127, Math.min(127, Math.round(r[1]))) });
      if (res.ok) {
        hasta = reloj() + ENFRIAMIENTO_S * 1000;
        const dx = Math.max(-127, Math.min(127, Math.round(r[0]))), dz = Math.max(-127, Math.min(127, Math.round(r[1])));
        if (!A.view.movimientoReducido?.() && A.view.movimiento?.(A.self(), MOV)) jugadas++; // DSH3: the clip starts when it is asked, not a round trip later
        for (const fn of alPedirFns) { try { fn(dx, dz); } catch { /* a listener must not stop the rest */ } }
      }
      return res;
    },
    /** The page: a roll was asked and sent (the heading, -127..127). It draws the body ahead of the server's push (apps/plaza/voltereta-adelanto.ts). */
    alPedir(fn: (dx: number, dz: number) => void): void { alPedirFns.push(fn); },
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange(() => { for (const fn of oyentes) fn(); if (interruptor.activa()) api.view.precargarMovimientos?.(MOV.clips); });
    api.on("permiso", (m) => { estado.puede = m.encender === true; });
    api.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); hasta = 0; if (jugadas > 0) { jugadas = 0; api.view.movimiento?.(api.self(), null); } }); // DSH3: no roll after all: the clip played ahead stops
    api.on("rueda", (m) => {
      if (Number(m.quien) === api.self() && jugadas > 0) { jugadas--; return; } // played already, when it was asked
      if (!api.view.movimientoReducido?.()) api.view.movimiento?.(Number(m.quien), MOV);
    });
    api.action({
      id: "voltereta", get label() { return tx("Roll", "Voltereta"); },
      get description() { return tx(`Roll about ${VOLTERETA_M} m the way you head`, `Ruedas unos ${VOLTERETA_M} m hacia donde vas`); },
      get describe() { return tx(`Roll about ${VOLTERETA_M} m the way you are heading (X); ${ENFRIAMIENTO_S} s to recharge`, `Rueda unos ${VOLTERETA_M} m hacia donde vas (X); ${ENFRIAMIENTO_S} s de espera`); },
      run: () => { pagina.pedir(); },
      restante: () => pagina.restanteMs(),
      disponible: () => interruptor.activa(),
    });
  });
  return { parts: [parte], interruptor, voltereta: pagina };
}

const pagina = crearCliente();
export const interruptor = pagina.interruptor;
export const volteretaDePagina = pagina.voltereta;
export default pagina.parts[0];
