# Elements (`features/elementos/`): water, fire, smoke and dust

What it is: things of the world that move by themselves. `tipo` is `agua` (a pond), `fuego` (a campfire with flames,
smoke, sparks and a flickering light), `humo` (a smoke column) or `polvo` (dust the wind carries). Each is a state entry
with a position, saved across restarts, and visible only to people within 160 m. Render side:
`packages/render/src/elementos.ts`, `particulas.ts`; quality by device tier. The wider picture (entorno + elements) is
[entorno-y-elementos.md](entorno-y-elementos.md).

## State fields
`tipo`, `x`, `y`, `z` (m), `ancho` × `largo` (surface: water, dust), `alto` (smoke, dust), `tamano` (fire, smoke),
`giro` (degrees), `color` (0xRRGGBB; the fire ignores it), `intensidad` (0–4), `nombre` (empty = decoration; without a
name the server uses «Estanque», «Hoguera», «Columna de humo»; dust stays decoration). At most 300 per zone.

## Verbs
`poner` («poner un elemento»), `cambiar` («cambiar un elemento»: send all values;
without `nombre` — or with `"-"` — the name stays, `""` goes back to the type's default), `quitar` («quitar un elemento»),
`aguaHeredada` («poner el estanque de la naturaleza», once) and `vaciar` («quitar todos los elementos»). All need the
permission to build; others get `rechazado` with the reason.

## Events
`permiso` (silent, whether you may build), `hecho` (silent, which element changed), `rechazado` (announces the reason).

## How a world enables it
Always on. A world ships its starting elements in `entorno/elementos.json`
(`numinia-engine/elementos@1`, read once, only while the zone has none saved). A line with an unknown `tipo` is skipped
and the log says which types exist. From `test/elementos.test.ts`:
```json
{ "schema": "numinia-engine/elementos@1", "elementos": [ { "tipo": "fuego", "x": 1, "z": 2, "nombre": "Hoguera de la plaza" } ] }
```
No template in the repo ships an `elementos.json` today.

## Accessible path
Every named element has a card (`role: objeto`, actions `cambiar`, `quitar`), so a blind person hears «Hoguera» or
«Estanque» when near and an agent reads the same card. Builders use the builder panel or the verbs above.

## Limits
Animation stops much nearer than the 160 m reach; the 300 cap and the per-person rate (10 changes a second) keep the
state small. Particles are built once per element and reused.
