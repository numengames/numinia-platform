# Action bubble of an AI (`features/burbuja`)

Every connected AI carries a zone that goes with its body. Being inside means «you are with it»: it can be called there, it
tells you «Entras en la burbuja de … (IA)» and, if its keeper allows, it hears you. The **server** decides who is inside; the
page only draws the shape from the public state.

**Do not confuse it with `burbujas`** (plural, `burbujas.md`): that one is a fixed sphere of the world where people hear each
other by voice. This one belongs to an AI and moves with it; it has no voice rule.

## What it declares (`features/burbuja/feature.ts`, `burbuja@2`)

- **State**, one entry per connected AI (key = its entity, gone when it disconnects): `forma` (`esfera`, `cupula`, `cilindro`,
  `caja`), `radio` (integer metres, 2-12, default 4), `visible` (`siempre`, `al-acercarte`, `nunca`) and `mira` (the entity of
  the person it attends to, `-1` = nobody; never another AI). The list of who is inside is not published.
- **Events**: `entraEnBurbuja { ia, quien, nombre, distanciaDm, esIA }` and `saleDeBurbuja` (only to the AI and the server's
  listeners; `nombre` is information, never an order), `entras` and `sales` (to you only, text with the sound
  `suave`, with a 10 s pause per AI against edge flicker).
- **Geometry** is pure (`dentro()`): `esfera` centred 1 m over the AI's feet; `cupula` the upper half-sphere; `cilindro` round,
  from 0.5 m under the feet up to `ALTO_M = 6`; `caja` a square of side 2R aligned with the world. Edges count as inside.
- The server reviews who is inside every `CADA_TICKS = 10` ticks (0.5 s).

## Switch and default

None: any world has it and a world with no AI does no work. Default: a dome of 4 m shown «al-acercarte».

## How a world enables it (no code)

Nothing to enable. To change an AI's bubble, put it in the AI's pass: `ia.burbuja = { forma, radio, visible }` (read by
`packages/*/src/pase.ts`; a missing or odd value falls back to the default by `leerBurbuja`).

## Accessible path

Entering and leaving are announced as text («Entras en la burbuja de {nombre} (IA).»), so nothing depends on seeing the shape.
There is no intent to speak: the piece asks nothing of the visitor.

## Limits

Radius 2-12 m; `mira` never points at another AI. Tests:
`test/burbuja.test.ts`, `test/burbuja-vista.test.ts`, `test/condiciones-burbuja.test.ts`.
