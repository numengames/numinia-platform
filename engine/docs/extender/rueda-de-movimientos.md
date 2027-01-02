# Movement wheel (J7b): the moves are data, the wheel is a page piece

Detail moved out of `llms.txt`, which keeps one short pointer to this page. Nothing was changed in the text below.

## From llms.txt: Movement wheel (J7b) (moved verbatim)

Movement wheel (J7b): the moves are data in features/gestos/movimientos.ts (clips from activos/animaciones, UAL1 CC0), the wheel apps/plaza/rueda.ts (hold G), its arithmetic packages/client/src/rueda.ts, the avatar side view.movimiento (packages/render/src/avatares*.ts).

## Added later (GES2): two moves made by hand

«Aplaudir» (ring Reacciones) and the floor «Sentarse» (ring Social) play clips no free library has, so they are our own CC0 work, written by `tools/vrma/hacer-a-mano.mjs`: see `docs/extender/clips-a-mano.md` (what they are, how to make them again, what is measured). Each ring holds at most eight moves (`test/rueda.test.ts` pins it): to make room for the clap, «Encajar» moved from Reacciones to Combate. The chair pose of a seat of the world is not a move of the wheel (`SENTADO_EN_ASIENTO` in `features/gestos/movimientos.ts`).

## In a headset (VRA1)

The wheel cannot be opened inside a headset. The wrist menu's «Gente / People» list ends with a «Gestos / Gestures» row whose view lists
the wheel's own favourites (`__numinia.rueda.estado().favoritos`, up to eight) with «Do / Stop» on each, and asks the wheel's own request
(`gestosDePagina.hacer` / `.parar`). The rows are pure (`apps/plaza/gestos-vr-logica.ts`); the list of moves is not touched by it.
Details: `docs/extender/vr-mandos.md`.
