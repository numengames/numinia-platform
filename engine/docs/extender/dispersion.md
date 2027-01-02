# Spreading a crowd of bots over a world's map (MUL1)

Headless bots (`node packages/server/src/bots.ts`, the plaza's life, the load tests) used to wander round the entry point, ±20 m, so a
crowd of them stood in one bunch. With `--mundo <folder>` each bot gets **its own home point** over the walkable ground of the world,
walks there and wanders round it. The baked far crowd (`multitud.md`) then draws people spread over the map instead of one blob.

```
node packages/server/src/bots.ts --n 24 --url ws://127.0.0.1:8790 --mundo <world folder or plantillas/qa-range>
```

| Piece | File | What it does |
|---|---|---|
| Placement (pure, seeded) | `packages/instance/src/dispersion.ts` | `repartir(mapa, n, { semilla, minDist })`: best-candidate sampling over the walkable ground, one figure per zone first, a hard minimum spacing (relaxed and **reported** when the map is too small), `medirReparto` = nearest-neighbour distance and zones / 20 m cells with a figure |
| The map of a world folder | `packages/server/src/bots-mapa.ts` | reads `entorno/entorno.json` (entry point), `entorno/lucha.json`, `datos/objetos.jsonl` and the `.glb` extents: bounds, solids (box-collision objects taller than 0.5 m, the dummies), a clear ring round the entry point, one zone per object of at least 6 m² (+ one for the dummies) with an 8 m margin |
| A bot with a home | `Bot` in `packages/instance/src/index.ts` (third constructor argument) | heads for home (runs when far), wanders `HOGAR_RADIO_M` (3 m) round it, slides sideways when a wall stops it; with no home it behaves exactly as before |
| Several processes | `--seed <first index> --total <n>` | every process computes the same plan and takes its own slice of it; `--semilla-mapa <n>` picks another arrangement |
| Measure | `tools/medir-reparto.ts` | before / after on an in-process instance, or on a real server with `--url` |

## Rules

- **Nothing here touches the simulation.** The places are only where headless clients choose to walk; the server still applies every input, so the fingerprint, the wire format and the per-tick cost do not change. The count of bots and the baking are untouched.
- **Deterministic.** A folder, a count and a seed always give the same list (integer generator from `core`, no clock, no `Math.random`). The same seed and map in two processes give the same plan.
- **Walkable only.** A place is inside the map, off every solid (plus 1 m), off water, and outside the entry ring (the entry point's radius + 3 m). An object collided by its triangles (stairs, ramps, parkour) is walked over, so its footprint stays open. Water is supported by the placer (`Mapa.agua`); no world file names water yet, so the loader passes none.
- **Spacing is honest.** The wanted spacing is 0.7 × the side of the square each figure owns; if the map is too small the placer relaxes it a quarter at a time and `espaciado` says what it really kept.
- **A map with no ground** (no objects, or all solid) gives no places: the bots keep the old wander and the log line says so.

## Accessible path

Nothing new is added to the world: bots are ordinary players, already in the state card, the nearby list and the map. The only new switch is a command-line option of a developer tool.

## Check

- Unit: `node --test --experimental-strip-types test/dispersion.test.ts` (spacing, walkable ground, determinism, zones, relaxed spacing, before/after in a headless instance, a home-less bot unchanged).
- Numbers: `node tools/medir-reparto.ts --n 24` (in-process) and, against a real server running the QA Range, `node tools/medir-reparto.ts --url ws://127.0.0.1:<port> --n 24 --segundos 100`.
