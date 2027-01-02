# Headset controls as one table (VRA1): dash, flying up/down, gestures and «go to» without leaving the headset

`docs/extender/vr-locomocion.md` says how a person walks, runs, turns and jumps with the controllers. This page keeps the **whole
scheme as data** and adds what a person in a headset could not do before: make a gesture, see how to go up and down while
flying, dash only where the world has it, and go to someone from the wrist menu's lists.

The scheme is `MANDOS_VR` in `packages/render/src/vr-mandos-tabla.ts`: one row per control with a stable `id`, the input, the
context it lives in, what it does and when it does nothing, in es + en. The docs, the controls sheet, the QA mission and agents
(`__numinia.menuVR.mandos()`) read the same rows; `test/vr-mandos.test.ts` keeps them together (two rows may never claim the
same input in the same context, and every id below must be named here). Nothing in this page touches the simulation, the wire
format or the fingerprint: the page turns a press into the request the computer already sends, and the server decides.

| id | Input | Where | What it does |
|---|---|---|---|
| `andar` | left stick | anywhere | Walk any way, relative to the head; held at the edge it runs (`vr-locomocion.md`). |
| `girar` | right stick left / right | anywhere | Snap turn, one step per push. Never a smooth turn. |
| `saltar` | **A** (right) or **X** (left) | anywhere | Jump; in a dialogue it chooses the answer you are on; with the jetpack on the ground it takes off. |
| `usar` | trigger, ray on it | anywhere | Talk to or use what the ray points at, including every button of the wrist menu. |
| `agarrar` | grip (or a pinch) | anywhere | Pick up what the hand touches; the free hand next to the one that carries something takes it over. |
| `impulso` | click of **either** stick | anywhere | The dash, where the world has it (below). |
| `soltar` | stick click held 0.5 s | hand carries something | Lets it go (the press itself also asks for the dash, as it does anywhere: see «Known quirk»). |
| `subir` | right stick **up** | only while flying | Climb: the same input as Space on the computer. |
| `bajar` | right stick **down** | only while flying | Descend: the same input as Ctrl on the computer. |
| `menu` | **Y** (left) | anywhere | Opens or closes the wrist menu. |
| `atras` | **B** (right) | anywhere | Closes the menu; with no menu, leaves the dialogue. |
| `gestos` | wrist menu › People › Gestures, ray + trigger | wrist menu | Makes one of your favourite gestures (below). |
| `ir` | wrist menu › People «Go to them», ray + trigger | wrist menu | Takes you next to that person (below). |

The xr-standard numbers `vr.ts` reads are `BOTON_VR` (trigger 0, grip 1, stick click 3, A/X 4, B/Y 5); a test reads `vr.ts` and
fails if the code and the table disagree.

## The dash in the headset (`impulso`)

A click of either stick (its rising edge: holding it does not repeat) is the dash, the same request as the T key, the touch
button and the agent's `impulso` verb: `view.vr.takeImpulso()` → the page's tick → `impulsoDePagina.pedir()`
(`features/impulso/client.ts`; the 6 m, the 2 s of recharge, the heading and every refusal are that piece's own — this story only
calls it). The heading is the way you last pushed the left stick, or straight ahead if you have not walked yet
(`apps/plaza/impulso-rumbo.ts`).

- **Only where the world has the piece.** The click asks only when the server's catalog lists `impulso`
  (`hayImpulso(session.features.catalog)` in `vr-mandos.ts`): before the catalog arrives, or in a world without the piece, nothing is
  asked. (The page's own action list cannot tell: it holds every piece the page was built with, in every world.)
- Not with a dialogue or the menu in front (the click would be a press on it), and never as run or jump.
- While it recharges the server refuses and the reason is shown in the notices, as on the computer.
- **Known quirk (since the dash's first version, not changed here).** A stick click held 0.5 s on the hand that carries something
  lets it go (`manos.ts` `SOLTAR_PULSAR_MS`), and the same press also asked for the dash at the moment it went down. A person who
  wants to drop a thing is therefore also dashed. The fix would be to ask for the dash on release when the hand is full; it is
  left to the owner (question in the VRA1 report).

## Flying up and down (`subir`, `bajar`)

While the server has you flying (`session.volando()`: the jetpack, or a world's flight), the right stick pushed **away** from you
climbs and **towards** you descends. The page sends the same two bits a held Space and a held Ctrl send (`BTN_JUMP` and
`BTN_BAJAR` in `apps/plaza/main.ts`; the keyboard's own are `botonesDeVuelo` in `apps/plaza/vuelo-teclas.ts`); the server moves you. The decision is
`direccionVuelo(ry, bloqueado)` in `vr-mandos.ts`: past 0.5 of the travel (after the dead zone) it is +1 or −1, otherwise 0; with a
dialogue or the entry bubble using the stick it is always 0. It has exactly three answers, never a ramp: the page adds no
acceleration to the view, which follows the simulation's position of your feet as it does when walking.

- The snap turn keeps the stick's left/right; up/down on the ground does nothing at all (it never jumps and never walks).
- **Comfort.** The vignette closes in for a vertical push **while flying**, at the same comfort level as walking
  (`hayMovimientoVR` in `vr-mandos.ts`; `controles.confortVR`, and the reduced-motion floor of `vr-locomocion.md` applies).
  A vertical push on the ground moves nothing, so it darkens nothing. `view.vr.alturaVuelo()` marks «flying» for 250 ms each time
  the page asks (the page asks every tick, only while flying), so the vignette also lets go a quarter of a second after the flight.

## Back to walking (`aterrizar`), the sheet again (`controles`), the head under the body (`recentrar`)

Three things a live headset session asked for (2026-12-12, «¿cómo se saltaba?», «ya no salta … como corres así no corro», «no estoy
dentro, como que me eché un poco más atrás»). What was seen is the person's own words and the trace; the causes below are read in the code.

- **`aterrizar`.** While flying the simulation turns A/X into *climb* (`BTN_JUMP` is the flight's up) and the walking pace into the flight's
  five-times pace, so a person still flying finds that the jump «does not jump» and the run «does not run». The only way back used to be
  the menu's Land row (or `/aterrizar`). Now the right stick held **down** for 0.6 s with the floor under you asks to land (`vr-aterrizar.ts`,
  `apps/plaza/main.ts` `readButtons`): the jetpack's `despegar(false)` when you wear one, else `vueloDePagina.volar(false)`; the server decides
  and the pack stays on. While you are still sinking (the height changes) it is a descent, not a request. Lifting the thumb re-arms it.
- **`controles`.** The controls sheet came up once on entering and stepped aside for good when the menu opened. The menu's VR settings now
  start with a «Controls / Controles» row that shows it again in front of you (`view.vr.verMandos()`).
- **`recentrar`.** Room-scale steps move the real head inside the rig and the simulation never sees them (only the stick moves the avatar),
  so a jump pad (radius 1.2 m), a trigger zone or a «within 2 m» measure from the avatar's feet, not from where you stand. On entering,
  and from the «Recenter / Recentrar» row, the view shifts the same sideways correction the wall-push uses (`vr.ts` `recentrar`, decision in
  `vr-recentrar.ts`: only past 0.3 m on entering, 0.1 m when asked) so the head is over the feet. Only the view moves: the server's position of
  the avatar is never changed by a page. `view.vr.desvioCabeza()` gives the gap in metres for checks and agents.

## Gestures in the wrist menu (`gestos`)

The movement wheel (`apps/plaza/rueda.ts`, hold G) cannot be opened inside a headset, so the wrist menu carries the **same eight
favourites**. The last row of «Gente / People» is «Gestos / Gestures» (hidden where the world has no `gestos` piece or hides the
gestures from the interface with `interfaz.ocultar`); its button opens the view, a loose view of the panel
(`VISTAS_SUELTAS` in `packages/render/src/menu-vr.ts`: the list of sections has no room for a tenth row).

- **Same list, same limit, same request.** The rows are `__numinia.rueda.estado().favoritos` (what the person chose on the computer
  or the phone, up to `PORCIONES` = 8; the wheel's initial eight until they choose), named and grouped as the wheel names them
  (`features/gestos/movimientos.ts`, not changed here). «Do / Hacer» calls `gestosDePagina.hacer(id)`, the wheel's own call, so the
  page's pace (one a second, three in a burst) and the server's decision apply as they do there.
- The move you are making says «Stop / Parar» (`gestosDePagina.parar()`); one that is not a favourite gets a row of its own on
  top, so a person can always end what they are doing.
- A refusal (too fast, unknown, the server's) is told in the headset's note with its reason and the menu stays open; when the
  gesture went, the note says it («Doing: …») and the menu steps aside so the person can see their avatar.
- With no favourites the view says where to choose them (the wheel on the computer or the phone). Choosing favourites inside
  the headset is out of scope (a full 3D wheel is a later story).
- The pure rows are `apps/plaza/gestos-vr-logica.ts` (`favoritosVR`, `vistaGestosVR`, `filaEntradaGestosVR`, `respuestaGestoVR`,
  `hayGestosVR`); `xr-menu.ts` only builds the panel from them. Without a gesture: `__numinia.menuVR.contenido("gestos")` and
  `__numinia.gestos.hacer(id)`.

## Go to someone (`ir`)

- **People / Gente** already had «Go to them / Ir a su lado» on every row (and an AI's beacon where trips are off).
- The server may still refuse (a place that is not free, the person left): the reason is shown in the note and nothing moves.

## Accessible path

Every verb here also has a way that needs no controller gesture: the dash (key T, the touch button, the agent's `impulso`), flying
up/down (Space and Ctrl, the agent's flight verbs), gestures (the wheel on the computer and the phone, `gestos.hacer(id)`, the agent's
verbs) and «go to» (the «Gente» panel, the map's «Ir», the chat orders, `viajar.ir`). Inside the headset the wrist menu's rows are
pressed with the ray, a pinch or a fingertip, and every row says what it does in words (the notes are also read by the page's
announcements).

## Movement help in the headset (bare hands and wrist)

`apps/plaza/guia-vr.ts` (state, pure), `lineasMovimiento` in `apps/plaza/xr-mandos.ts` (the words) and the Settings row «Movement help»
in `apps/plaza/xr-menu.ts`. Two ways in, one set of words:

- **First time, bare hands only.** When VR starts and the headset extras are on screen, `menuVR.ayuda.alEntrar()` opens the guide: one
  gesture per step for the setting in force (`controles.gestoAndarVR`: point = walk, jump; row = walk, brake, jump), with «Next» and
  «Skip guide». Skipping or finishing writes `numinia.vr.guia.movimiento` in `localStorage`; entering again does not repeat it. With
  controllers (or before the session lists any input) it is never imposed. No storage or a locked one: it is shown again, no error.
- **From the wrist, any time.** Settings › «Movement help» › «See». The card reads the input (`view.renderer.xr.getSession().inputSources`:
  any controller = controllers, only tracked hands = hands) and the setting at each paint, and the page calls `menuVR.ayuda.refrescar()`
  on the session's `inputsourceschange`, so going from hands to controllers shows the new card at once. An open guide for bare hands
  closes when controllers appear, without marking it as seen.
- **Changing the gesture without leaving VR.** `controles.gestoAndarVR` is a row of the wrist menu's Settings: − or + goes from Point to Row
  and back, at once. The movement help and its guide read the new one the next time they are opened.

The page's two calls live in `apps/plaza/guia-vr-cable.ts` (`cablearGuiaVR`, called from `main.ts` inside the VR-only block): on
`sessionstart` it waits (every 250 ms, up to 15 s) for `view.vr.estadoPaneles().extras` and then calls `alEntrar()`, retrying when the
input sources change; the hands' `salto` event is the guide's jump step (`menuVR.ayuda.hecho("saltar")`). Walking and braking have no hand
event: those steps advance with «Next». Without a gesture: `menuVR.ayuda.{entrada, gesto, lineas, abrir, alEntrar, refrescar, hecho, guia}`.

Checks: `test/guia-vr.test.ts`, `test/xr-menu-ayuda.test.ts`, `test/guia-vr-cable.test.ts` (all with stubs). Not verified on a real
headset: that a Quest lists tracked hands as `inputSources` with `hand` set when the controllers are put down, that the guide shows
in front of the eyes right after the first calm frames, and the feel of each step. QA missions in the QA world (`qa.json` of this slice).

## Checks

- Pure: `test/vr-mandos.test.ts` (the table, the dash gate, the flight decision, the vignette decision, the sheet's lines, this page)
  and `test/vr-gestos.test.ts` (the wrist rows and the menu built from a fake page: gestures, «Ir» in both lists).
- The controls sheet shown on entering (`apps/plaza/xr-mandos.ts`) names the dash and the flight in its eight lines
  (`test/xr-mandos.test.ts`).
- With a headset emulation: `tools/e2e-piernas/vr-locomocion.mjs` (the stick click dashes; the right stick up/down climbs and
  descends only while flying) and `tools/e2e-piernas/menu-vr.mjs` (the wrist menu's gestures row and «Ir»), run by
  `tools/auto.sh e2e` with the other legs.

## Not verified without a real headset

The emulator presses buttons and moves sticks, and the tests call the page's own functions; none of it proves how it **feels**.
Not verified on a real device: that the stick click is comfortable to press while walking (it is the dash and, held, the drop);
that the right stick's up/down is easy to hold without brushing the snap turn; the vignette's look and timing while climbing; the
panel's text size and the row targets of the new «Gestures» view and the «Go» buttons at arm's length; that the dash's heading
feels right when the head and the stick point different ways. The QA missions (keys `vr-gesto`, `vr-impulso`, `vr-volar`, `vr-ir`)
are written for a person with a headset to answer these.
