// subtitulos — client part (V13 slice 2). Decides nothing: it tells the server whether this page reads captions (the device
// setting «Subtítulos de voz») and passes on to the page what the server says to the speaker: «someone reads you» (the
// notice itself reaches the live region through the declaration's `announce`; here the «CC» badge follows).
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart } from "../../packages/feature/src/index.ts";
import { subtitulos as decl } from "./feature.ts";

export function crearCliente() {
  let A: ClientApi | null = null, quiero = false;
  const oyentes = new Set<(n: number) => void>();
  const estado = { lectores: 0, avisos: 0 };
  const decir = (): void => { A?.send("leer", { si: quiero }); };
  const subtitulos = {
    /** The setting changed (or was read at start): remember it and tell the server. Before the catalog arrives, `listo` repeats it. */
    leo(si: boolean): void { if (si === quiero) return; quiero = si; decir(); },
    /** How many people read you now, as the server last said (0 = nobody, or no notice yet). */
    get lectores(): number { return estado.lectores; },
    /** The server tells this speaker that readers appeared (n > 0) or went away (0). */
    alCambiar: (fn: (n: number) => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.on("listo", () => { if (quiero) decir(); });
    api.on("leen", (m) => { estado.lectores = Math.max(1, Number(m.n) || 1); estado.avisos++; for (const fn of oyentes) fn(estado.lectores); });
    api.on("dejanDeLeer", () => { estado.lectores = 0; for (const fn of oyentes) fn(0); });
  });
  return { parte, subtitulos };
}

const pagina = crearCliente();
export const subtitulosVoz = pagina.subtitulos;
export default pagina.parte;
