# Base space (`features/espaciobase/`): an empty night world with a line-mesh ground

What it is: feature id `espacio-base`. A world that turns it on is an empty night world: no grass, trees or fauna; the
ground is a mesh of luminous lines over near-black, with stars and a moon. The server only validates and publishes the
file (one state entry, `mundo`); the page draws the mesh from the same seed (`packages/render/src/espacio-base/`) and the
collision mesh follows the same height (`packages/sim/…/terreno-malla.ts`). Nothing here touches the simulation or the
fingerprint. Day and night are the environment's clock, not this piece's.

## The file: `entorno/espacio-base.json` (`numinia-engine/espacio-base@1`, `features/espaciobase/esquema.ts`)
Every key is optional; the file's presence is the switch.
- `activa` (bool, default true): false leaves the ground flat and plain.
- `semilla` (int 0–2147483647): same number, same relief around the central plateau (the plateau is flat for everyone).
- `objeto` (house-library model id, default `logo-khepri`, or `null` for none).
- `agentes` (0–5, default 1): round agents that are born switched off near the start.
An unknown key or wrong value is an issue that says how to fix it; a wrong file is not used and the log says why.

## Verbs (need the permission to build)
`encender` («encender o apagar el espacio base», writes `activa`), `semilla` («cambiar la semilla del espacio base»),
`restaurar` («restaurar el espacio base»: file as in a new world, on, default seed). All rewrite the file and every page
applies it live. If nature is also on, nature wins: turn it off first.

## Events
`cambiado` (announced: «El espacio base del mundo está encendido/apagado», low importance), `rechazado` (announces the reason).

## How a world enables it
Put the file in `entorno/`. A new world is born with it on (`ESPACIO_BASE_NUEVO` in `packages/server/src/mundo-carpeta.ts`);
it is also in the Entorno panel switch row. Example, the QA world template (`plantillas/qa-range/entorno/espacio-base.json`),
which ships it off:
```json
{ "schema": "numinia-engine/espacio-base@1", "activa": false, "semilla": 42 }
```

## Accessible path
The three verbs have spoken names and the Entorno panel buttons; the state entry has no card because it puts nothing
in the world to stand beside. The change is announced as text and a soft sound.

## Limits
Drawn on demand: no work when `activa` is false. The line mesh uses the same quality tiers as the rest of the render.
