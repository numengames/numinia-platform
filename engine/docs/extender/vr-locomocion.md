# Moving in VR (VRL1): both sticks, every direction, run, jump, no sickness

The house convention for standalone headsets (controllers with a thumbstick each). Nothing here touches the simulation,
the wire format or the fingerprint: the page only turns the sticks into the same inputs the keyboard sends
(`axes()` + the run flag + the jump press); the sim and the server decide where you end up.

| Control | What it does | Where |
|---|---|---|
| Left stick, any direction | Walks that way **relative to where the head looks** (not the controller, not the rig). Up = forward, down = back, sideways = strafe, diagonals blend. | `vr.ts` `update()`, `vr-direccion.ts` `empujeEnMundo` |
| Left stick held at the edge | **Run**: past 0.9 of the travel (after the dead zone) for 0.3 s; it holds until the push falls under 0.7. | `vr-correr.ts` |
| Right stick left / right | Snap turn (15 / 30 / 45°, setting `controles.giroVR`, 30° by default), one step per push, re-armed when the stick returns to the middle. | `vr.ts` |
| Right stick held **down** on the floor, flying | Lands (0.6 s): back from flying to walking, so A/X jumps and the stick runs again (`vr-aterrizar.ts`, `docs/extender/vr-mandos.md`). | `vr-aterrizar.ts` |
| Right stick up / down | Nothing on foot (a dialogue uses it to move through its answers); it never jumps. **While flying** it climbs (up) and descends (down), the same input as Space and Ctrl (`docs/extender/vr-mandos.md`). | `vr-mandos.ts` `direccionVuelo` |
| **A** (right) or **X** (left) | Jump (in a dialogue: choose the answer you are on). | `vr.ts`, `view.vr.takeJump()` |
| Thumbstick **click** | Not used for moving: it belongs to the dash (`view.vr.takeImpulso()`, only where the world has the dash piece; `docs/extender/impulso.md`) and to «hold to drop» (`manos.ts`). | |
| Wrist menu › People › **Gestures**, «Go to them» | The wheel's eight favourite gestures, and a trip to a person (ray + trigger): `docs/extender/vr-mandos.md`, which also keeps the whole scheme as a table. | `apps/plaza/gestos-vr-logica.ts`, `xr-menu.ts` |

**Why the run is a held edge and not a button.** The grip already picks things up and drags panels, the click is the dash, and
a run that needs a second finger is hard to do while walking. A push that only brushes the edge (turning the stick, a flick)
must not throw you into a 4 m/s run, which is what makes people dizzy: hence 0.3 s at the edge before it starts. The run holds
until 0.7 because the push wobbles around the gate; with one threshold the pace would flicker between 1.5 and 4 m/s. The
edge is measured after the dead zone (`DEADZONE` 0.2, rescaled), so a raw push of ~0.92 already counts.

**One controller.** With no left controller in the session (asleep, or you hold one only) the right stick walks, in every
direction, and nothing turns you (`palancasDeMando` in `vr-direccion.ts`). Tracked hands keep their own gestures (pinch and
point to walk, both wrists up to jump, `docs/extender/andar.md` for the pace).

**Comfort.** The camera in VR is the headset's own pose inside the rig; the rig follows only the sim's position of your feet
(and its jumps). It is never parented to your avatar's animated head or to another body, so another person walking about, or
your own walk bob, does not move your view (`tools/e2e-piernas/vr-locomocion.mjs` measures both). The vignette darkens the
edges while you move or turn (`controles.confortVR`, 80 % by default). With «reduce motion» (`accesibilidad.menosMovimiento`)
on, the stick never runs and the vignette is at least the middle step (`REDUCIDO_CONFORT` 0.6, `view.vr.movimientoReducido`).

**Help.** The VR controls sheet (`apps/plaza/xr-mandos.ts`, shown on entering) lists the stick, the run, A/X, the dash and the flight, in es + en;
`test/vr-locomocion.test.ts` keeps it equal to the code, and `test/vr-mandos.test.ts` checks it names the dash and the flight. Every verb is also reachable without a gesture on the desktop (keys,
the wrist menu, the agent's verbs): this page only adds the headset binding.

**Check.** Pure parts: `test/vr-locomocion.test.ts`. With a headset emulation: `node tools/e2e-piernas/vr-locomocion.mjs`
(8 directions at two head yaws, the right stick, the run's timing and hysteresis, A and X, the click, another person walking
about, no bob), run by `tools/auto.sh e2e` with the other legs.
