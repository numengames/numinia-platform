# An explosion in four beats (EFX4)

Something blows up: a flash, a fireball, black smoke, and it is gone in 1.5 s. It is an engine piece of the effects family
(`docs/extender/efectos.md`): any feature asks the view, and a world without any code asks it from **the cable**
(`disparadores.json`). Nothing here touches the simulation, the fingerprint or the wire format of the sim.

```ts
a.view.efectos?.explosion({ x, y, z }, "suelo" | "aire", tamano?);   // metres; tamano 0.5–3, 1 = a barrel (default 1)
```

A wrong site falls back to `"suelo"`, a size out of range is clamped, a point that is not numbers is ignored: it never throws.

## The four beats (`packages/render/src/explosion-politica.ts`, `TIEMPOS`)

| beat | when | what |
|---|---|---|
| flash | 0 – 80 ms | cream rays and a white disc on a dark edge, much bigger than the blast |
| fireball | bursts 50 – 300 ms, burns out to 1.0 s | eight orange, red and cream blobs, each with a dark edge |
| smoke | 300 ms – 1.0 s | nine near-black blobs growing and rising |
| fade | 1.0 – 1.5 s | everything fades to nothing |

On the ground: a flat shock ring along the floor (520 ms) and chunks that jump (700 ms). In the air: a ring facing the viewer
(420 ms) and chunks that fly every way. Shapes are flat, with a dark edge, and are drawn a little **behind** the point with
`depthWrite: false`, so a body standing in the blast is never covered.

## Cost (principle 2)

- Cold: the drawing is its own chunk (`explosion.ts`), fetched by the first request (or `view.efectos.precargar`); the facade in
  `packages/render/src/index.ts` is a few lines. Nothing is built until the first explosion is asked, and no frame runs while none is alive.
- Four at once at most (`EXPLOSIONES_MAX`); the fifth reuses the oldest. Geometry and materials are built once and shared; the
  evaluation writes into one reused object: no allocation per frame.
- Lower tiers draw fewer pieces (`PERFILES`): tier D has no chunks and fewer blobs. Decided by the quality tier, never by browser name.
- **Reduced motion** (`reducido()`): no flash, ring, smoke or chunks, no shake: one still fireball that fades in 0.6 s.

## The shake: one path, only for people near

The explosion calls EFX2's `sacudir` (never a second camera shake): `"mediana"` within 12 m × size of the blast (6–36 m),
`"pequena"` up to twice that, none beyond (`sacudidaPorDistancia`, the distance is 3D). Never in a headset, never with reduced
motion, never when the page does not know where it stands. A person far away still sees the blast, without shaking.

## From the cable, with no code

In `entorno/disparadores.json` any button, zone, signal or mission step takes a receiver:

```json
{ "accion": "explota", "objeto": "Barril" }
{ "accion": "explota", "x": 11, "y": 2.5, "z": 5, "sitio": "aire", "tamano": 1.5 }
```

- `objeto` (id or exact name) → the blast is where that thing stands; otherwise the point `x y z`. A thing that is not in the world is
  logged by the server and nothing is drawn. `sitio`: `suelo` (default) or `aire`. `tamano`: 0.5–3 (default 1).
- The reader (`leerReceptor`) returns the reason in the world's language, never throws, and drops the whole line with «receptor N: …».
  The editor of the cable, the sentence it reads aloud («hace explotar “Barril”») and the AI tool (`proponer_cable`: «a thing» or
  «a point») all know the action.
- `features/disparadores` asks the cable's action, returns `false` for `explota` (one receiver, one owner) and
  `features/explosion/server.ts` answers: it finds the place and tells only the pages within **40 m** (`near` + `radius`, never everyone).
  The event `explosion.explota` carries `x y z sitio tamano texto`; its page part hands it to `view.efectos.explosion`.
- Any other piece of the server can do the same: `crearExplosion()` has the one door `explota(punto, sitio, tamano, nombre)`.
- Accessible path: the event's text («Una explosión en Barril») goes to the live region, so whoever cannot see it, reads it. There is
  **no «boom» in the house sound catalogue** (`features/sonido/catalogo.json`) today, so the announcement is text with the house notice
  sound; a recorded boom would be one line there.

## Checks

- `test/explosion.test.ts`: beat timings, reduced motion, no allocation, shake distance rule, clamps, seeded variation; the drawing
  with a real three.js scene (cold, pool, beats, ground vs air, behind the point, tiers); the cable (validation, sentence, AI tool,
  `lugarDe`) and two worlds end to end (a button, a named thing; near and far pages).
- `tools/e2e-piernas/explosion.mjs`: a real page; the four beats, the shake near and far, reduced motion; one picture mid-fireball
  (`EXP_SHOT=<file>`).
- `view.efectosEstado().explosiones` (`__numinia.view`) reads what is built and alive, for checks and agents.
- The QA world (`plantillas/qa-range`) has two buttons, «Blast button (ground)» and «Blast button (air)», each wired by cable.
