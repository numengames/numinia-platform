# Hall of the Ancestors (`features/ancestros`)

A stone hall in the plaza with a tribute hologram inside: a translucent bust that lights up when you come near and, when you
speak to it, says one of the Three Laws of Robotics and, beside it, one of our own rules for an AI in a world (AGW rules).
Everything is text on screen; there is no recorded or cloned voice, and the label says it is a dramatization. Longer
recipe: `salon-de-los-ancestros-y-el-tributo-a-asimov.md`.

## What it declares (`features/ancestros/feature.ts`, `ancestros@1`, level `base`)

- **State**, one entry per thing of the hall: `tipo` (`holograma` or `muro`), `nombre`, `x`, `y`, `z`, `rumbo` (degrees),
  `radio` (reach to speak, m), `encendido` (someone is near) and, for walls, `solido` plus the box `bx0…bz1`. Walls have no
  name and are solid; the hologram has a card with `interact: { intent: "hablar" }`. Pages get it from `ALCANCE_M = 90` m.
- **Intent** `hablar { pnj }`: within `HABLAR_M = 3` m. It says the next law in turn (1, 2, 3, 1…, no randomness) with one of
  four rules beside it, rotating. Spoken form: «hablar con el holograma». Rate 1/s, burst 2.
- **Events**: `despierta { pnj, nombre }` (to you, when you come within `DESPIERTA_M = 8`; it sleeps again past `DUERME_M = 10`),
  `dice { quien, pnj, x, z, ley, texto, regla, nuestra }` (to the speaker and those within `CERCA_M = 14`, sound `magia`) and
  `rechazado { motivo }`. The server looks at who is near every `CADA_TICKS = 4` ticks.

## Switch and default

No switch. By default the hall (12 m square, door to the south, at x 0, z −48) and one hologram are in the world.

## How a world enables it (no code)

`entorno/ancestros.json` (`numinia-engine/ancestros@1`) is read by `features/ancestros/server.ts`:
`{ "hologramas": [{ id, nombre, x, z, y?, rumbo?, radio? }], "muros": [{ id, x0, z0, x1, z1, y0?, y1? }] }`. A list that is missing keeps that half of the house's;
a bad entry is left out and the log says why. To have no hall, give empty lists: this is
what `plantillas/qa-range/entorno/ancestros.json` and `plantillas/blank-world/entorno/ancestros.json` do.

## Accessible path

«E: hablar con el holograma» on a PC, the action button on a phone, ray and trigger in VR. The law and the rule are announced
as text («{texto} — {regla}: {nuestra}»); waking is announced too. No part of it needs hearing or sight.

## Limits

Walls are collision boxes only; the hologram never moves. Ids are `[a-z0-9-]{1,16}`. Tests: `test/ancestros.test.ts`.
