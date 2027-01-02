# Jetpack (v2): a backpack in the world, taken into your inventory, that lets you fly (five times faster, in a flying pose) while you wear it

**v2 (2026-12-09)** — what changed from v1:

- **Speed, decided by the server's simulation.** While flying (`MODO_VOLANDO`) the step is `FLY_FACTOR` = 5 times the walking / running one sideways (walk key 2 → 10 m/s,
  run 6 → 30 m/s) and `FLY_VERT` = 3 times vertically (6 / 18 m/s), with acceleration and braking scaled the same (`packages/sim/src/index.ts`). A fast step is walked in
  `FLY_SWEEP_M` (0.25 m) pieces so it never crosses a wall. On foot nothing moved: the reference fingerprint is unchanged. Published in `limits.json` (`avatar_fly_speed_ms`).
- **Flying pose** (`packages/render/src/postura-vuelo.ts`, `avatares-vrm.ts posturaVuelo`): no jump clip; the body tips forward (11° hovering up to 72° at 10 m/s), arms swept
  back, legs together and trailing, toes pointed, head up; blended in and out in 0.25 s; the backpack tilts with the body. A procedural pose on the bones: no clip, no asset
  (so nothing to license). Everybody sees it (`view.postura`, from the shared worn entry `w<entity>`).
- **The backpack goes to the inventory.** `E` beside the pack in the world is `coger`: a relic of class `jetpack` (`otorga` with `unico`, so one per person) lands in the
  inventory; the pack in the world stays for the next person. It is worn and taken off from the inventory (Carry / Put away): the inventory tells the server (`portado`) and the
  server puts it on or off. `/quitar` and the «Take off the backpack» button do the same. Leaving takes it off but the inventory keeps it carried, so it goes on again on return.
- **Taking it off in the air does not drop you.** The server keeps the flight (`baja`), the page holds «descend» (`jetpack.descendiendo()` → `BTN_BAJAR`) and the pack comes off
  when the simulation says the person stands (or after 20 s for a page that never descends). The old «E: take it off» (which dropped people) is gone.
- **No gesture needed.** Every verb has a key, an HTML button, a chat command and an agent verb (`coger`, `quitarse`, `despegar`; the inventory's `equipar`/`desequipar`). In VR:
  equip from the wrist watch → Menu → Bag (the inventory panel), fly with the thumbsticks: left = move (five times faster), right up/down = climb / descend (`view.vr.alturaVuelo()`; the decision is `direccionVuelo` in `packages/render/src/vr-mandos.ts`, the comfort vignette follows it, `docs/extender/vr-mandos.md`). Not tested on a headset: the emulated leg and the unit tests only.

`features/jetpack`: a jetpack is an OBJECT of the world. Walk up to it, press `E` and you put it on your back; everyone sees it on your avatar
(boxes and cylinders drawn by the page, `render/puestos.ts`, no asset). While you wear it you fly with **no limit**: no fuel, no recharge. Take it
off, or leave, and you land, lose the permission and the backpack is back where it was. It uses the flight that already exists (`features/vuelo`,
`ORDER_VOLAR`): Space climbs, Ctrl or C descends. This piece only **grants and takes back** the permission.

- **World**: `entorno/jetpacks.json` = `{ "schema": "numinia-engine/jetpacks@1", "activa": true, "sitios": [{ "id": "m1", "x": 3, "y": 0, "z": 4, "etiqueta": "Backpack" }] }`.
  Up to 16 sites. No file = off, cost 0, simulation fingerprint untouched. A switch «Jetpacks» in Features (same pattern as seats, dice, staff) turns it on
  or off for the world; turning it on with no sites puts one beside whoever flips it and saves it in the file.
- **Who decides: the server.** `ponerse` needs a free pack within 2 m (`api.within`), no other pack on you and the norms accepted; then
  `api.concederVuelo(e, true)` (new in `ServerApi`: a grant per avatar, whatever the world's `vuelo` says; the instance forgets it when the avatar leaves, so a reused
  entity number never inherits it). `quitarse`, `/quitar`, leaving or switching the piece off call `concederVuelo(e, false)` and `ordenar(e, { volar: false })`.
  The page only asks.
- **Verbs** (all reachable without a gesture: key, HTML button, chat, agent): `ponerse {cosa}` («E: ponerte la mochila»), `quitarse` (button «Take off the
  backpack», «E», `/quitar`), `despegar {activa}` (button «Fly» / «Land»; with the pack on, Space on the ground also asks to take off; `/volar` and `/aterrizar`
  work too). Without a pack `despegar` is refused and says how to get one. Each has a `spoken` name; the `cambio` event announces who put it on or took it off;
  the card (`state.card`) says what it is and what it does.
- **On the back**: `view.lleva(entity, { model: "forma:jetpack", donde: "espalda" })`. A `model` starting with `forma:` is not a file: the page draws the shape.
- **One pack per person, one person per pack.** A worn pack shows no plinth label; the free one is back on its plinth.
- **Not here (later)**: flying with a two-hand gesture in VR; fuel.
- **QA**: the QA Range template (`tools/plantilla-qa-range.mjs`) carries `entorno/jetpacks.json` and the checklist has four `jetpack*` steps
  (`packages/server/src/qa-pruebas.json`, judge «movement»). Tests: `test/jetpack.test.ts`.

**Worn on the body (2026-12-11)** — the pack (`render/puestos.ts` `mochilaJetpack`) hangs from the VRM's chest bone (`avs.pecho`: upper chest, else chest, else spine), `ATRAS_PECHO_M` behind it, turned and tilted with the wearer; a capsule body keeps the old place behind its centre. One shared set of geometries and materials serves every wearer (taking it off disposes nothing). While the flying pose is on, a fixed glow shows under the two nozzles (no animation: nothing flickers, nothing runs per frame when idle). Your own body is not drawn in first person, so neither is the pack there. Late joiners learn who wears it from the same worn entry `w<entity>`. Tests: `test/jetpack.test.ts`.
