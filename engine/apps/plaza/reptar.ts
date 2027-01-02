// Low crawl input. The sim reads BTN_REPTAR as a held level, so two sources make it: the rebindable key, held (the page's gated
// key set lets go of it by itself), and a latch switched by the phone's «…» menu or the VR wrist menu, so nobody has to hold a
// gesture. The latch never outlives control of the avatar. Pure: no DOM; apps/plaza/main.ts feeds it.
import { BTN_REPTAR } from "../../packages/sim/src/index.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export function crearReptar(o: {
  /** May the page act on the avatar now (control-entrada `puede`)? */
  puede(): boolean;
  volando(): boolean;
  /** Is the crawl key held (in the gated key set)? */
  tecla(): boolean;
  /** Text for whoever toggled it from a menu. */
  decir(texto: string): void;
}) {
  let fijado = false;
  return {
    activo: (): boolean => fijado,
    /** What the menu entry says now: what pressing it does. */
    etiqueta: (): string => fijado ? tx("Stop crawling", "Dejar de reptar") : tx("Crawl", "Reptar"),
    alternar(): void {
      if (!o.puede() || o.volando()) { o.decir(tx("You cannot crawl right now.", "Ahora no puedes reptar.")); return; }
      fijado = !fijado;
      o.decir(fijado ? tx("Crawling", "Reptando") : tx("Getting up", "Levantándote"));
    },
    /** This tick's bit. */
    botones(): number {
      if (o.volando()) { fijado = false; return 0; }
      return fijado || o.tecla() ? BTN_REPTAR : 0;
    },
    /** Control lost (focus, gate, reconnection, photo mode). */
    soltar(): void { fijado = false; },
  };
}
export type Reptar = ReturnType<typeof crearReptar>;
