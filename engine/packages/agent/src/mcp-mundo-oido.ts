// mcp-mundo-oido (consola, story 3): the bridge's ear for the voice clips people send from the console of its bubble.
import { T } from "./fuente.ts";
import type { Cuerpo } from "./index.ts";
import type { BuzonLlamadas } from "./buzon-llamadas.ts";
import { limpia } from "./percepcion.ts";
import { oirClip } from "./oido-ia.ts";
import type { Oido, ReceptorClips } from "./oido-ia.ts";
import { VOZIA_ENTENDIDO } from "../../net/src/index.ts";
import type { VozIAMensaje } from "../../net/src/index.ts";

/** What the ear needs of the bridge (PuenteMundo passes itself): no keys, no pass. */
export type PuertaOido = {
  readonly cuerpo: Cuerpo | null;
  readonly clips: ReceptorClips;
  readonly oido: Oido | null;
  readonly log: (l: string) => void;
  readonly ahora: () => number;
  readonly buzon: BuzonLlamadas;
  contestarDeTarjeta(m: Record<string, unknown>, c: Cuerpo): void;
  /** One clip at a time through the ear, and the time of the last call. */
  oyendo: Promise<unknown>; llamada: number;
};

/** Story 3: a piece of a voice clip a person sent to this AI (the world gives it to nobody else). The whole clip goes through the ear, one at a time; the
 * person is told what came out of it, and the words reach the brain as a call «with its voice» (the same mailbox as the button and `/name`). Nothing of the audio is kept. */
export function alVozIA(p: PuertaOido, c: Cuerpo, m: VozIAMensaje): void {
  if (m.tipo !== "pieza" || p.cuerpo !== c) return;
  const clip = p.clips.pieza(m);
  if (!clip) return;
  const quien = m.entidad;
  p.oyendo = p.oyendo.then(async () => {
    const r = await oirClip(p.oido, clip);
    if (r.motivo !== undefined) p.log(T`[bridge] hearing failed: ${limpia(r.motivo)}`); // the owner's log: what to change (never the audio or the words)
    if (p.cuerpo !== c) return;
    c.s.responderVozIA(quien, r.codigo, r.texto);
    if (r.codigo !== VOZIA_ENTENDIDO) return;
    const llamada = { quien, nombre: p.buzon.dentro.get(quien)?.nombre ?? "", texto: r.texto, modo: "voz", t: c.tick };
    p.llamada = p.ahora(); p.buzon.llamada(llamada); p.contestarDeTarjeta(llamada, c);
  }).catch(() => {});
}
