# Things you pick up (`features/cogibles`)

A thing of the world that anyone can carry. You ask `coger` from close by and the **server** hands it to you: every page then
draws it in the carrier's hand (`view.lleva`, the same hook that dresses a good) and takes it off the floor. `soltar` leaves
it where you stand; leaving the world drops it too.

It is **not** a quest item (`cosa@1` of `features/misiones`) and not a good that is yours (`features/bienes`).

## What it declares (`features/cogibles/feature.ts`, `cogibles@1`, level `base`)

- **State**, one entry per thing (key = id, `[a-z0-9-]{1,16}`): `nombre`, `x`, `y`, `z` (where it lies), `modelo` (sha256 of a
  `.glb` the server has active; empty = the house box), `escala` (0.05-4, default 0.4), `manos` (1 or 2: how many hands it needs, default 1), `mano` (0 = right, 1 = left: where it sits while carried), `radio` (reach, m; it is **0 while
  someone carries it**, so nobody sees «E: coger» on an empty floor) and `portador` (entity number, `-1` = nobody).
  Card: `role: "objeto"`, `actions: ["coger", "soltar", "lanzar"]`, `interact: { intent: "coger", prompt: "coger {nombre}" }` (no `hold`: COG1, a press takes it).
- **Intents:** `coger { cosa }` (you must be within reach and nobody carries it; with the one-hand rule you carry nothing else) and `soltar { cosa }`
  (empty `cosa` = the last one you took). Both 2/s, burst 4. Spoken: «coger la cosa», «soltar la cosa».
- **Events:** `cambio { quien, cosa, nombre, que, texto }` with `que` = `cogida` or `soltada` (to those near, `CERCA_M = 30`
  m, sound `suave`); `rechazado { motivo }` (too far, someone has it, your hand is full).
- **Tap, not hold (COG1):** `coger` is instant on a press. A repeat of the same `coger` within `REPETIDO_TICKS` (10 ticks, 0.5 s) of a take is ignored without an error (a doubled key press); later it says «Ya llevas…». The nearest-target rule that picks between a door, a button and a thing is unchanged.
- **Hands (COG1):** by default one thing per person (`EN_MANOS_MAX = 1`, the old refusal «Ya llevas algo»). A world turns two hands on with `"manos": 2` at the top level of `interacciones.json` (`MANOS_MAX = 2`). Then a person holds two one-hand things (the right hand first, then the left) or one two-hand thing (a line with `"manos": 2`). Taking something that does not fit drops the **oldest** at your feet and takes the new one, in one event: «X suelta A y coge B». `soltar` with no id drops the last one taken; `lanzar` with no id throws the right-hand one. Pages draw the right-hand thing as before and the left-hand one through `view.lleva(entity, model, "izquierda")`; a two-hand thing is drawn in the right hand.

## How a world enables it (no code)

`interacciones.json` in the world folder (`numinia-engine/interacciones@1`), list `cosas`. No file, no things, same sim
fingerprint. A malformed line is dropped and the log says why.

```
{ "manos": 2, "cosas": [{ "id": "caja", "nombre": "Caja", "x": -6, "z": 0 }, { "id": "arca", "nombre": "Arca", "x": -6, "z": 3, "manos": 2 }] }
```

Optional fields: `y`, `modelo`, `escala`, `radio`, `manos` (1 or 2 per thing). The top-level `"manos": 2` is optional; without it the world keeps one thing per person. This is `CAJA` of `test/interacciones.test.ts`.

## Accessible path

«E: coger Caja» on a PC, the action button on a phone, ray and trigger in VR. Drop with `Q`, the action button or `/soltar` in
the chat. An agent: `features.use("cogibles", "<id>")`. Both events are announced as text with a sound.

## Limits

Two hands at most (one without the world's `manos: 2`); no physical grab in VR (ray and trigger like the rest). Tests: `test/interacciones.test.ts`. Longer recipe: `puertas-botones-y-cosas-que-se-cogen.md`.

## Seeing it (COG2)

- **In a headset** what you carry is drawn in the hand that took it (the controller's anchor), not on the avatar's arm (the body is drawn collapsed under the head there, so it looked like it vanished). The halo that shows which thing the hand would take is stronger (0.4).
- **Where it rests:** dropping a thing, or a throw landing, raises a short column of light with its name over the spot (`MARCA_MS`, 4 s), for you only. Hypothesis, not measured in a headset: the Quest report of 2026-12-12 said the held ball «disappeared».
- The QA Range's gold cube is no longer pure metal (it drew black without an environment map). Test: `test/cogibles-marca.test.ts`.
