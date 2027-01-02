# Reactive surroundings (rings and grass wake)

The place answers the local player, in a world that asks for it: `"reactivo": true` in its `entorno/entorno.json` (absent = off; the
world's file's, no panel changes it). Picture only, no verb. The rings' code is fetched only with the switch on and some surface in the
world (swimming water, pond, water element or path); off, nothing extra is drawn and the mesh is freed. The grass still parts around
where you stand, as before.

Compatibility: an optional field with a default, last in the `entorno` state and `ajustar`, so the piece stays at `version: 1`
([COMPATIBILIDAD](../COMPATIBILIDAD.md): additive). No migration: data saved without it loads as off, and the world's file then
applies. A version bump would instead refuse going back to the previous engine.

| You walk on | What happens | Where |
|---|---|---|
| water: swimming water, the nature's pond, a water element | a flat ring every 0.8 m, gone in 1.2 s | `packages/render/src/reactivo.ts` |
| a painted floor path (`entorno/entorno.json` `caminos`), feet at floor height | a short ring in the path's colour, 0.7 s | same |
| grass (nature on) | it stays down behind you and springs back in 1.4 s | `packages/render/src/naturaleza/estela-hierba.ts` |

- Caps per tier: `limits.json` `reactive_rings`, `reactive_grass_footprints`. Tier D has neither, and fetches no code for the rings.
- «Reduce motion» turns both off (the grass still parts around where you stand, as before).
- Cost: rings are one instanced draw call while one is alive and none otherwise; the grass wake uses the shader's existing 4 push
  slots, so no new draw call, triangle or program.
- Accessible path: decoration only; it carries no information that the water or path does not already give.
- To make another surface answer: give `crearReactivo` a way to ask for it (as `elementos.aguaEn` and `caminos.sobre` do); the ask is
  made once per step walked after loading. Before loading, surface discovery checks only new horizontal positions;
  a surface added while standing still is discovered on movement. Losing the local player resets the step anchor.
