// aspecto — client part (PZ3). It draws nothing of its own: the look is the avatar's shared state (features/avatar), drawn by the
// code that already draws a chosen avatar, and the swap's blink is the trip light (EFX3). Here: the wardrobe's menu (a lazy page
// module opens it), the blink's two moments, and the Features switch's state.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg } from "../../packages/feature/src/index.ts";
import { aspecto as decl } from "./feature.ts";

export function crearCliente() {
  let A: ClientApi | null = null;
  let encendido = false;
  const estado = { puede: false, ultimoRechazo: "" };
  const oyentes: ((e: string, m: Msg) => void)[] = [];
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    for (const e of ["menu", "destello", "rechazado"]) api.on(e, (m) => { if (e === "rechazado") estado.ultimoRechazo = String(m.motivo); for (const f of oyentes) f(e, m); });
    api.on("permiso", (m) => { estado.puede = m.encender === true; });
    api.on("encendido", (m) => { encendido = m.activa === true; });
  });
  const interruptor = { estado, activa: (): boolean => encendido, poner: (activa: boolean) => A?.send("encender", { activa }) ?? { ok: false as const, why: "no" } };
  return { parts: [parte], aspecto: { interruptor, cambiar: (cosa: string, a: string) => A?.send("cambiar", { cosa, aspecto: a }), volver: () => A?.send("volver", {}), alMenu: (f: (m: Msg) => void) => { oyentes.push((e, m) => { if (e === "menu") f(m); }); }, alDestello: (f: (m: Msg) => void) => { oyentes.push((e, m) => { if (e === "destello") f(m); }); }, alRechazo: (f: (t: string) => void) => { oyentes.push((e, m) => { if (e === "rechazado") f(String(m.motivo)); }); } } };
}

const pagina = crearCliente();
export const aspecto = pagina.aspecto;
export const interruptor = pagina.aspecto.interruptor;
export default pagina.parts[0];
