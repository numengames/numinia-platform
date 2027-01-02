// voz-ia — client part (VOZ1). Only the switch: whether this world has the AIs' voice on follows the server's state entry «voz»; the
// The Features row only asks (`encender`) and the server checks who may. What is spoken, and how, is apps/plaza/voz-ia.ts.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart } from "../../packages/feature/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { CLAVE, vozIa as decl } from "./feature.ts";

type Res = { ok: true } | { ok: false; why: string };
const SIN = (): Res => ({ ok: false, why: tx("the AI voice is not on this server", "la voz de las IA no está en este servidor") });

export function crearCliente() {
  let A: ClientApi | null = null;
  const estado = { puede: false, ultimoRechazo: "" };
  const oyentes = new Set<() => void>();
  const interruptor = {
    estado,
    /** Is the AIs' voice on in this world now (the server's entry exists and says so)? */
    activa: (): boolean => (A ? A.state.get(CLAVE)?.activa === true : false),
    poner: (activa: boolean): Res => (A ? A.send("encender", { activa }) : SIN()),
    alCambiar: (fn: () => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange(() => { for (const fn of oyentes) fn(); });
    api.on("permiso", (m) => { estado.puede = m.encender === true; });
    api.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); });
  });
  return { parts: [parte], interruptor };
}

const pagina = crearCliente();
export const interruptor = pagina.interruptor;
export default pagina.parts[0];
