// trepar — client part (TRE1, sim 11). The page does not climb: the simulation does, from the page's own input (the stick against a
// climbable face, or BTN_TREPAR held), so the prediction here lands where the server does. This part keeps what the page needs:
// whether climbing is on in this world (the server's state entry «mundo»), the switch row of the Features window (it only asks; the server
// checks who may), the held «Climb» request of a key or a phone button (`sujetar`, read once per tick by the page: `quiere()`), the
// way without a page's input stream (`trepar(on)`, the intent: an agent), and the «you are up» notice and the near's climbing events.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { CLAVE, trepar as decl } from "./feature.ts";

type Res = { ok: true } | { ok: false; why: string };
const SIN = (): Res => ({ ok: false, why: tx("climbing is not on this server", "el trepar no está en este servidor") });

export function crearCliente() {
  let A: ClientApi | null = null;
  const estado = { puede: false, ultimoRechazo: "" };
  const oyentes = new Set<() => void>();
  let sujeto = false; // All page controls share the latch cleared by the input gate on interruption.
  const interruptor = {
    estado,
    /** Is climbing on in this world now (the server's entry exists and says so)? */
    activa: (): boolean => (A ? A.state.get(CLAVE)?.activa === true : false),
    poner: (activa: boolean): Res => (A ? A.send("encender", { activa }) : SIN()),
    alCambiar: (fn: () => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };
  const trepar = {
    /** The page's key or button: hold (true) or let go (false) «climb»; the page reads `quiere()` every tick and sends BTN_TREPAR with its input. Nothing is held while climbing is off. */
    sujetar: (on: boolean): void => { sujeto = on && interruptor.activa(); },
    quiere: (): boolean => sujeto && interruptor.activa(),
    /** The way without a page's input stream (an agent, a headless client): the intent. The server holds the button for you until you let go (or leave). */
    trepar: (on: boolean): Res => A ? A.send("trepar", { on }) : SIN(),
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange(() => { if (!interruptor.activa()) sujeto = false; for (const fn of oyentes) fn(); });
    api.on("permiso", (m) => { estado.puede = m.encender === true; });
    api.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); });
    api.action({
      id: "trepar", get label() { return tx("Climb", "Trepar"); },
      get description() { return tx("Climb the face in front of you", "Trepas por la pared que tienes delante"); },
      get describe() { return tx("Climb the face in front of you (again: let go)", "Trepa la cara de delante (otra vez: soltar)"); },
      run: () => { trepar.sujetar(!sujeto); },
      disponible: () => interruptor.activa(),
    });
  });
  return { parts: [parte], interruptor, trepar };
}

const pagina = crearCliente();
export const interruptor = pagina.interruptor;
export const trepaDePagina = pagina.trepar;
export default pagina.parts[0];
