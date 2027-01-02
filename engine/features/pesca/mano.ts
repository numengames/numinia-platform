// pesca — the rod in a hand, read the SAME way in VR and in AR (pure: no three, no DOM; test/pesca-mano.test.ts).
// Headset QA 2026-12-15: the rod, the line, the cast, fishing with the bare hand and leaving must behave identically in both
// modes. So both modes feed this module and nothing else decides: whether a wrist flick casts or
// strikes and whether the hand reels (`crearLectorCana`). The mode only says where the world is anchored (VR: the boardwalk's world
// group; AR: the AR reference space) and where the hand is; the numbers are the same.
import { crearGestos, conHisteresis, type Gesto } from "./gestos.ts";

type P3 = { x: number; y: number; z: number };
// (where the rod is — `canaDeMano` — lives in packages/render/src/cana.ts, next to the rod's drawing: both views are in `render`, which may not import features)
export type EntradaLector = {
  /** ms */ t: number;
  /** a point of the rod 1 m out from the hand, in any one space (the gestures read its speed) */ punta: P3 | null;
  /** the flattened look direction, same space */ mirada: { x: number; z: number } | null;
  fase: "nada" | "espera" | "mordisqueo" | "picada" | "pelea";
  /** trigger, or pinch, or fist: 0 open … 1 closed (a boolean source gives 0 / 1) */ cierre: number;
  /** a tracked hand (not a controller): its joints jerk when it closes or opens, so gestures sleep around it */ mano?: boolean;
};
export type SalidaLector = { lanzar: boolean; tiron: boolean; recoger: boolean; gesto: Gesto | null };

/**
 * The reader of one rod in one hand. Per frame: a flick forward while nothing is cast = `lanzar`; a lift or pull back at the bite or
 * in the fight = `tiron`; a closed hand (trigger, grip-pinch or fist) at the bite or in the fight = `recoger` (hold it), open = let
 * the line slack. A hand that closes or opens jerks tracked joints, so the gestures sleep for a moment around it (as VR always did);
 * `silenciar()` does the same on demand (rod just taken, handed over, pond just placed).
 */
export function crearLectorCana() {
  const g = crearGestos(), apretado = conHisteresis();
  let quietoHasta = 0, cerradoAntes = false, esperaSoltar = false, recogiendo = false;
  return {
    muestra(e: EntradaLector): SalidaLector {
      const cerrado = e.cierre > 0.5;
      if (cerrado !== cerradoAntes) { cerradoAntes = cerrado; if (e.mano) { quietoHasta = Math.max(quietoHasta, e.t + 250); g.reiniciar(); } }
      let gesto: Gesto | null = null, lanzar = false, tiron = false;
      if (e.punta && e.mirada && e.t >= quietoHasta) {
        gesto = g.muestra({ t: e.t, x: e.punta.x, y: e.punta.y, z: e.punta.z }, e.mirada);
        lanzar = gesto.lanzar && e.fase === "nada";
        tiron = gesto.tiron && (e.fase === "picada" || e.fase === "pelea");
      }
      if (esperaSoltar && e.cierre <= 0.3) esperaSoltar = false;
      const quiere = e.fase !== "nada" && !esperaSoltar && apretado(e.cierre);
      if (e.fase === "nada") recogiendo = false;
      if (quiere !== recogiendo && e.fase !== "nada") recogiendo = quiere;
      return { lanzar, tiron, recoger: recogiendo, gesto };
    },
    /** The reel is held right now (what the last `muestra` said). */
    get recogiendo(): boolean { return recogiendo; },
    /** No gesture for this long (ms from `ahora`): a rod just taken, a pond just placed, a hand just handed over. */
    silenciar(ahora: number, ms: number): void { quietoHasta = Math.max(quietoHasta, ahora + ms); g.reiniciar(); },
    /** The rod was taken or passed to this hand: the hand is `cerrada` now (that closing is not a reel), `esperar` = it must open once before it can reel. */
    traspasar(o: { cerrada: boolean; esperar: boolean; ahora: number; ms: number }): void { cerradoAntes = o.cerrada; esperaSoltar = o.esperar; recogiendo = false; quietoHasta = Math.max(quietoHasta, o.ahora + o.ms); g.reiniciar(); },
    reiniciar(): void { g.reiniciar(); recogiendo = false; },
  };
}
export type LectorCana = ReturnType<typeof crearLectorCana>;
