# Automatic clips (ANI1): falling, landing, being down, picking up and flying

An avatar puts these clips on by itself, with nobody asking: no gesture, no wheel move, no new setting.

| Case | Clip (house file) | Source (CC0) | When |
|---|---|---|---|
| falling | `caer` (loop, 2.0 s) | UAL2 `NinjaJump_Idle_Loop` | after 0.35 s of going down faster than 1 m/s in the air |
| landing | `aterrizar` (once, 1.27 s, sped up to 0.8 s) | UAL1 `Jump_Land` | touching down at ≥ 10.5 m/s (about a 4 m drop), not running on, not «reduce motion» |
| being down | `caer-muerto` (once, then held on the floor) | UAL1 `Death01` (already a house clip) | for as long as the server keeps the card `d:<entity>` of `features/derribado` |
| picking up | `coger` (once) | UAL1 `PickUp_Table` (already a house clip) | when `features/cogibles` says `cambio { que: "cogida" }`: the server confirmed it |
| flying | `flotar` (loop, 4.2 s) | UAL1 `Swim_Idle_Loop` (already a house clip) | while the simulation says YOU fly (`session.volando()`, any source: `/volar` or a pack), not «reduce motion» |

Before this, a fall was drawn with the jump pose, a landing with the small squat, a downed person was only a label, a pick-up was a hop
and flying was the idle or the jump pose.

## The policy

`packages/render/src/avatares-auto.ts` (pure: no three.js, no DOM, no clock; the caller gives `ahora` in ms and `dt` in s). One call per body per
frame: `decidirAuto(avatar, volando, derribado, reducido, ahora, dt, durDe)` returns what to put on it. The result object lives in the body's own
`auto` memory and is reused, so a frame allocates nothing (phones stay cool). All of it is tested without a browser:
`test/avatares-auto.test.ts` (thresholds, priorities, frame rates 60/30/20, jump / second jump / drops of 1, 2, 3, 6 and 40 m),
`test/avatares-auto-pagina.test.ts` (the hooks below, on a headless page).

- **Priorities**, highest first: climbing > down > flying > falling > hard landing. Climbing is not this piece's: it chooses nothing while a body
  climbs. It reads the climb story's tracker when the body has one (`avatar.trepa`: `activa`, or its `peso` still fading out); a build without
  that story has none and the rule never fires.
- **Falling** counts the time a body is in the air (`estado "saltar"`: more than 0.15 m over the ground) going down faster than `CAIDA_VY_MS` (1 m/s,
  the smoothed vertical speed `seguirVuelo` already keeps). An ordinary jump (1.5 m) reaches 0.27 s; a step off a kerb, the flip of a second jump
  (it owns the air while it plays) and a flight never count. At `CAIDA_RETARDO_S` (0.35 s) the loop starts, and only then are its two files
  fetched (`pedir`): **an ordinary jump never fetches them**.
- **Landing**: the page keeps its own small squat for soft landings (an ordinary jump lands at 6.2 m/s smoothed; a 3 m drop at 9). A landing at
  `ATERRIZAJE_DURO_MS` (10.5 m/s smoothed, about a 4 m drop from rest; 3 m is soft, 5 m is hard) with the body slower than 2.5 m/s plays
  `aterrizar` once, sped up so the whole crouch fits `ATERRIZAJE_DURO_S` (0.8 s), over the squat; the speed-driven clip fades back in after.
- **Being down**: `features/derribado/client.ts` tells the view (`view.derribado(entity, true|false)`, new optional hook) when the card appears and
  goes. While it lasts, the avatar plays the move `MOV_DERRIBADO` (`quedarse`: `caer-muerto` once, then held; `suelo`: the lowest point of the body
  on the floor; `sujeto`: nothing walks it out of it). The move is asked for every frame, so a body that was drawn baked and dressed again lies
  down again. Standing up removes it the same frame. The server is what keeps them still (the `quieto` orders of `derribado`).
- **Picking up**: `features/cogibles/client.ts` plays `MOV_COGER` (`una`, up to 5 s, ended by walking away) on whoever the `cambio` event says
  picked something up, on every page that sees them. A refusal (`rechazado`) and a drop play nothing; where no avatar can play it (a capsule) the
  little hop stays.
- **Flying**: `createView` takes the option `avatares.volando` (the plaza gives `() => session.volando()`). For YOU only, a flight flag shows
  `flotar`; a jetpack keeps the pose it already had (`view.postura("vuelo")`, the forward tilt), whose idle is under it.
- **Reduced motion** (`accesibilidad.menosMovimiento`): no hard landing, no floating loop (the page's own pose stays, nothing bobs). The fall loop and
  the lying pose stay: they are poses, not shakes.

## No switch of its own

Each case rides on a piece that already has its switch: the lying pose follows `features/derribado`, the pick-up clip follows `features/cogibles`, the
floating follows the flight (`features/vuelo`, `features/jetpack`). Only the fall loop and the hard landing follow the jump itself, which every world
has. So there is no Entorno row for this, and nothing to turn on in a world template: a world that does not want one of these poses turns off the
piece behind it. If a world should be able to keep the old look of a fall, the one place for a switch is the `decidirAuto` call in `avatares.ts`,
behind an option like `volando`, fed by a row through `features/interruptor.ts` (not done: it needs a server piece and a world file).

## Everybody else

The same policy runs for every body from what every page already has of it: its height frame by frame, its speed, the downed card and the pick-up
event. Nothing is added to the wire or the simulation (fingerprint and formats unchanged). One limit: **only your own flight flag travels**
(`SNAPSHOT` `vuela` is in your own part); another person flying by `/volar` reads as a jump while they hover and as a fall while they come down faster than
1 m/s. Other people's jetpacks do show: `features/jetpack` tells the view. Sending the flag for everybody would be a wire change, not done here.

## Files and loading

Both new clips are house assets (`activos/animaciones/aterrizar.vrma` 78 kB, `caer.vrma` 89 kB), made by `tools/vrma/convertir.mjs` (UAL2 is now a
second source next to UAL1; the credit lines are in `activos/animaciones/LICENCIAS.md`, the SPDX annotation in `REUSE.toml`) and listed in
`activos/avatares/catalogo.json`. **Nothing here is in the first load**: the policy lives in the late half (`avatares-vrm.ts` re-exports it;
`avatares.ts` imports only its types) and each clip is fetched by `pedirAnim` the first time its case happens (`flotar` the first time you fly,
`caer-muerto` and `coger` through the move machinery). Until a file is there, the avatar keeps what it was drawing.

The page does not import `catalogo.json` (every byte of an imported JSON rides in the first load, and most of that file is paths, byte counts and
sources that only tools read). `node tools/avatares-catalogo.ts` also writes its slim twin `activos/avatares/catalogo-pagina.json` (id, name, hash,
length and stride of each clip: what the page reads), `apps/plaza/catalogo-avatares.ts`, `apps/plaza/tu-logica.ts` and `features/aspecto/server.ts` import that,
and `test/catalogo-pagina.test.ts` keeps the two in step and the page off the big one. A clip added to the catalogue therefore costs the first load
a hash and two numbers, not a path and a note.

## Where the hooks are

`packages/render/src/avatares.ts` (one `decidirAuto` call in `actualizar`, `derribado()` next to `postura()`), `packages/render/src/index.ts`
(`view.derribado`, option `avatares.volando`), `packages/feature/src/index.ts` (`derribado?` in `ViewHooks`), `apps/plaza/main.ts` (the two
wires), `features/derribado/client.ts`, `features/cogibles/client.ts`.

## In the QA Range

`tools/plantilla-qa-range.mjs` writes `"vuelo": "todos"` into the template's `entorno.json` (`test/avatares-auto-pagina.test.ts` keeps it there), so
`/volar` and `/aterrizar` work in that world and the floating loop can be seen without the jetpack (a pack keeps its own forward tilt). To turn it
off again, delete that line in the generator and run it. Where to see each case:

- **Falling and the hard landing**: in the climbing yard (south-west, x -48, z 38) climb `Climb block tall` (6 m) and let go; or `/volar`, hold Space
  until you are about 8 m up, then `/aterrizar`. `Climb block low` (3 m) shows the start of the loop and a soft landing.
- **Picking up**: press E at the `Red cube` (4.5 m west of the arrival point); the other four things in that column do the same.
- **Flying**: `/volar`, Space up, Ctrl down, `/aterrizar`.
- **Being down**: **not reachable there today**: the piece is off without an `entorno/derribado.json`, and the two training-yard dummies never strike
  back. To try it, add that file (`{ "schema": "numinia-engine/derribado@1", "activa": true }`) and a creature that does strike to `entorno/lucha.json`
  (the browser leg below does exactly that, in a throwaway world of its own).

## Checks

`node --test test/avatares-auto.test.ts test/avatares-auto-pagina.test.ts test/catalogo-pagina.test.ts` (headless). Two legs in `tools/e2e-piernas/`:
`avatares-auto-vrm.mjs` (no browser, no GPU: the real `createAvatares` with a house avatar and the real clips, fed what the simulation would
give it; its lying pose is driven through `view.derribado`, the hook the piece calls) and `avatares-auto.mjs` (real servers and pages). In a world
where everybody may fly it takes a jump, `/volar`, and `/aterrizar` high up. In a second throwaway world (`derribado.json` with 8 s down, and a guardian
six metres from where people appear) the guardian walks up and strikes until the person's life is 0, the server puts the card up, and the page lies the
avatar down, holds it and stands it up when the server brings the person back (`SHOTS=<folder>` saves a picture of the flight and one of the lying
avatar). What no leg does: show the clips *moving* on a screen (a person has to look), or see them from a second person's page.
