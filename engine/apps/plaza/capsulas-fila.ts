// capsulas-fila — the «Capsules» row of the Features window and the door behind it (CAP1). A small chunk fetched together with the panel, after the first
// frame: the first load carries only the line that asks for it. The door (capsulas-puerta.ts) keeps the row's switch and, the first time the world says
// the capsules are on, fetches the box (capsulas.ts: the panel, the arc and the puff), a chunk that a world with the piece off never gets. The words of
// the row live here and not in main.ts for the same reason.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Rt } from "../../features/capsulas/caja.ts";
import type { Pieza } from "./funcionalidades.ts";
import type { Vista } from "./capsulas.ts";
import { montarCapsulasPuerta } from "./capsulas-puerta.ts";

/** The row of the Features window, with its door: the switch's state (who may flip it, whether it is on) and the loader of the box. */
export function filaCapsulas(rt: Rt, view: Vista): Pieza {
  const interruptor = montarCapsulasPuerta(rt, () => import("./capsulas.ts"), (m) => m.montarCapsulas({ rt, view, gesto: (id) => rt.send("gestos", "hacer", { gesto: id }) /* the gestures piece's own verb: none of its code is imported here (that would split it out of the first load) */ }));
  rt.send("capsulas", "caja", {}); // this chunk is late: what the join told went by before the door listened (is it on? may I flip it?): ask once more
  return {
    id: "capsulas",
    get etiqueta() { return tx("Capsules", "Cápsulas"); },
    get titulo() { return tx("Turn the box of capsules of this world on or off for everyone (throw one and a whole activity unfolds where it lands, a fishing pond or a dartboard; pick it up and it folds back). Only visible to, and changeable by, whoever directs here or is in charge. Saved in capsulas.json.", "Encender o apagar la caja de cápsulas de este mundo para todos (lanzas una y se despliega una actividad entera donde cae, un estanque de pesca o una diana; la recoges y se pliega). Solo lo ve y lo cambia quien dirige aquí o manda. Se guarda en capsulas.json."); },
    get encendida() { return tx("Capsules on.", "Cápsulas encendidas."); },
    get apagada() { return tx("Capsules off.", "Cápsulas apagadas."); },
    interruptor,
  };
}
