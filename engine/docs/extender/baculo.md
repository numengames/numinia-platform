# Director's staff (`features/baculo`)

A staff is a thing of the world that lends the permission to direct (scenes, `/narrar`, `/convocar`, live light and fog, the
«Dirigir» button) to whoever holds it. Pass it and the other person directs. The **server** decides everything: who may take
it, to whom it goes, when it goes back. The page only draws the pedestal and the staff. It is a loan of `dirigir`, not a new
role (roles belong to the platform). Longer recipe and the switch pattern: `baculo-del-director.md`.

## What it declares (`features/baculo/feature.ts`, `baculo@1`, level `base`)

- **State**, one entry per staff (keys `b1`…`b5`): `nombre`, `x`, `y`, `z` (where it is now), `hx`, `hy`, `hz` (its pedestal),
  `modelo` (sha256 of a `.glb`, empty = a plain rod), `radio` (reach to take it, m; 0 while held) and `portador` (the holder's
  entity; `-1` free, `-2` kept a few seconds for someone who dropped off). Card `role: "objeto"`, `interact: { intent: "coger" }`.
- **Intents**: `coger { cosa }` (within `COGER_M = 2` m, staff free, you hold none, never an AI), `soltar`, `pasar { a }` (to
  someone within `PASAR_M = 6` m; empty = the nearest), `recuperar` (only who rules the world), `cantidad { n }` (only who
  rules, 1-5), `encender { activa }` (who directs here, or who rules).
- **Events**: `cambio { quien, a, cosa, nombre, que, texto }` (to those near, `CERCA_M = 30`; announced with the sound `suave`),
  `rechazado { motivo }`, `permiso { encender }` (to you only) and `concesion { persona, si }` (heard only by the server: the
  world's roles lend `dirigir` for as long as the staff is in a hand).
- A holder who drops off keeps the staff `GRACIA_S = 60` s; a moderator who removes them sends it back at once.

## Switch and default

Off by default and zero cost: without `entorno/baculos.json` there are no staffs and the sim fingerprint is the same as
without the piece. A row in the Features window (`id: "baculo"` in `apps/plaza/main.ts`) turns it on for who may; the server keeps
the choice in `baculos.json`.

## How a world enables it (no code)

Put `entorno/baculos.json` (`numinia-engine/baculos@1`) in the world folder. With the file the staffs are on unless it says
`"activa": false`. `cantidad` is 1-5; `sitios` are the pedestals (`x`, `z`, optional `y`). A badly formed site is left out and
the log says why. Real example: `plantillas/tabletop-rpg-room/entorno/baculos.json`:

```
{ "schema": "numinia-engine/baculos@1", "activa": true, "cantidad": 1, "sitios": [{ "x": 6.08, "y": 0, "z": 0 }] }
```

Turned on from the panel with no sites, the server puts a pedestal beside whoever turns it on and saves it.

## Accessible path

«E: coger el báculo» beside it on a PC; the action button on a phone; ray and trigger in VR. Spoken forms for screen readers
and agents: «coger el báculo», «soltar el báculo», «pasar el báculo», «recuperar los báculos». Every change is announced as
text (`{texto}`).

## Limits

An AI never takes a staff. The loan covers `dirigir` only; what a role already allowed stays. Tests: `test/baculo.test.ts`.
