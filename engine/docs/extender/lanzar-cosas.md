# Throwing what you carry (TIR1, cogibles v1)

A thing of the floor you picked up (`features/cogibles`) can be thrown as well as dropped. The page says **how hard** (0-100) and **where
it aims**; the server decides everything else (the transform is never trusted).

## The verb
`lanzar { cosa, fuerza, dx, dy, dz }` (spoken: «lanzar la cosa»; 2/s, burst 4). `cosa` empty = what you carry.
- Speed = `LANZAR_V_MIN` (4 m/s) at charge 0 … `LANZAR_V_MAX` (14 m/s) at charge 100. Charge outside 0-100 is clamped.
- Aim: any vector, normalised. Its vertical share is clamped to `LANZAR_ABAJO_MAX` (−0.5) … `LANZAR_ARRIBA_MAX` (0.85); a vector with no
  horizontal part (straight up or down) or no length is refused with a reason (`rechazado`) and the thing stays in the hand.
- It leaves `LANZAR_MANO_M` (1.3 m) above the feet and `LANZAR_ADELANTE_M` (0.6 m) ahead, with `radio` 0 (nobody can take it in the
  air: `coger` answers «va por el aire»), and flies with gravity (`LANZAR_GRAVEDAD`), one step per tick (`api.onTick`, 20 Hz), through the
  same state key, so every page that sees it draws it moving. The shared state is the only thing that moves: the simulation and its
  fingerprint never hear of it.
- One ray (`api.rayo`) at the throw along the aim: a wall of the world's collision mesh within the throw stops the thing, which falls
  straight down from there. No mesh = no wall.
- It lands on the flat floor at the height of the thrower's feet (0 when airborne), or after `LANZAR_VUELO_MAX_S` (8 s), or at the world's
  edge, with its `radio` back; it **stays where it lands** (like a drop). A thrower who leaves does not stop the flight.
- Events: `cambio` with `que: "lanzada"` at the throw; `aterriza { cosa, nombre, metros, texto }` at the landing («Pelota cae a 12 m»),
  both announced to those near.

## On each device
| Device | Gesture | Code |
|---|---|---|
| PC | hold **L** (Settings → Controls, «Throw what you carry»), a power bar grows for 1.2 s, release to throw where the camera looks; the «Throw» chip of the action bar does a medium throw | `apps/plaza/lanzar.ts` |
| Phone | the «Throw» button of the action bar: a medium throw where the camera looks | `features/cogibles/client.ts` (`lanzarYa`) |
| VR | open the grip (or the pinch) while the hand moves ≥ 1.2 m/s: it goes the way the hand moved, as hard as the hand (7 m/s = full) | `packages/render/src/mano-lanzamiento.ts`, `manos.ts` (event `lanzar`) |
| Agent | `__numinia.cogibles.lanzar(fuerza, {x, y, z})` or the `lanzar` intent in the catalog | `features/cogibles/client.ts` |

`apps/plaza/lanzar.ts` is fetched the first time something is in your hand (dynamic import from `main.ts`): nothing of it loads before
the first frame.

## Limits of this first version
- Flat floor: on terrain or stairs the thing lands at the height of the thrower's feet, not the ground under the landing point.
- It does not bounce, roll, or hit people.
- Cogibles are not saved across a server restart (the same as a drop; see the persistence rows of the backlog).
