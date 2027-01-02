# Effects any feature can ask for (EFX2): a hit mark and a view shake

Two purely visual effects, built once as engine pieces. A feature never draws them: it asks the view
(`api.view.efectos`, `packages/feature/src/index.ts`, type `EfectosVista`). Nothing here touches the simulation, the
fingerprint or the wire format, and neither effect carries meaning by itself: the caller keeps its number, its sound and
its announcement (the hit mark is `"silent"` because the blow already says «−N» and thuds).

```ts
a.view.efectos?.marcaGolpe({ x, y, z }, "normal" | "fuerte");   // a mark AT a world point (metres)
a.view.efectos?.sacudir("pequena" | "mediana" | "grande" | "continua");   // shake the WORLD view
a.view.efectos?.precargar?.();   // optional: fetch the drawing code ahead (a fight does it when it first hears of fighting)
a.view.efectos?.explosion({ x, y, z }, "suelo" | "aire", tamano?);   // EFX4: flash, fireball, black smoke; see explosion.md
```

## Hit mark

- What it is: a crisp 8-point star on a dark backing, a ring across it and sparks flying out, facing the viewer. Mixed colours
  (cream, orange, white, gold on near-black) so it reads on light and dark backgrounds. It sits 15 cm in front of the point, towards
  the viewer, and is at most ~45 cm wide, so it never hides what it marks.
- Timeline (`packages/render/src/efectos-politica.ts`, `MARCAS`): grows in 60 ms. **Normal**: gone at 220 ms. **Strong**: gone at
  320 ms, 1.5× bigger, ten sparks instead of six. Opaque for the first 60 % of its life, then fades.
- The fight (`features/lucha`) uses it: a plain blow is `"normal"`; an ability and a critical are `"fuerte"`, with the 5-frame hit
  pause (`PAUSA_FUERTE_FOTOGRAMAS`, a plain blow keeps 3) and a small shake of the striker's own view. The point is the creature's
  box at the spot nearest to whoever looks, at chest height (`features/lucha/marca.ts`; the server does not send a hit point).
- During the hit pause the mark keeps animating: the page redraws the held picture with only the marks moved
  (`view.dibujarMarcas()`, called from the frame loop while the pause lasts).
- Cost: geometry shared, each mark a small group in a pool of 8 (`MARCAS_MAX`), built the first time it is needed; the oldest is
  reused when all are busy. An idle mark is hidden. With no mark alive and no shake playing, nothing runs and nothing allocates.

## View shake

| size | duration | pattern |
|---|---|---|
| `pequena` | 0.18 s | vertical only |
| `mediana` | 0.30 s | vertical + sideways |
| `grande` | 0.46 s | vertical + sideways + a little roll (≤ 0.7°); the strongest, about 12 cm at its peak and 2–3° of tilt |
| `continua` | 2.2 s | a low rumble, almost only vertical; rises in 0.12 s, holds to 70 %, falls |

- It moves the camera (position in the camera's own frame, a small tilt that follows the offset — 0.35 rad per metre, so the look-at point moves more than the camera — and roll), not the page: the HUD, map and bars are DOM and stay still.
  Applied after the camera pose is placed for the frame, so the orbit state is never touched (the pivot's own smoothing, which keeps
  a jump from shaking the view, is in `camara-orbita.ts` and is unrelated).
- Strong first, decaying (a quadratic) to **exactly zero** at its duration; the pattern is two sines at unrelated paces per axis,
  with phases from an integer seed: no `Math.random`, the same seed gives the same shake (tests are stable). Never more than
  `SACUDIDA_TOPE` (16 cm up, 12 cm sideways, 0.02 rad of roll) and scaled by the lens (`escalaPorFov`).
- One shake at a time: a request replaces the one playing only when it is at least as strong as what is left of it.
- **Never in a headset or AR, never with «reduce motion»** — a rule inside the view, not a setting, and not something a feature has
  to remember to check. With «reduce motion» the hit mark does not grow or throw sparks: it shows at full size and only fades.
  A shake in progress stops at the next frame if either becomes true.

## Loading

`packages/render/src/efectos.ts` is its own chunk: the first request (or `precargar`) imports it. A request made while it loads
plays from the instant it was asked (and is dropped if it would already be over). Nothing of it is in the first load: the facade in
`packages/render/src/index.ts` is a few lines and the pure rules are only imported by the chunk.

## Checks

- `test/efectos.test.ts`: shake patterns per size, exact zero, caps, determinism, off in a headset and with reduced motion; mark
  lifetimes, reduced motion, the pool; the fight's use (mark on the box, 3 / 5 frame pauses, ability = strong + small shake).
- `tools/e2e-piernas/efectos.mjs`: a real page; marks on the dummy, the four shakes moving the camera and giving it back exactly,
  the HUD still, an ability, «reduce motion» (system preference); one picture mid-mark (`EFX_SHOT=<file>`).
- `view.efectosEstado()` (`__numinia.view`) reads the loaded state, marks alive, the pool and the shake playing, for checks and agents.

## For the next piece that wants a shake or a mark

Call the same two functions (the teleport look: no shake, it must not add another one). An explosion is already built on top of them
(`explosion.md`): it asks `sacudir("mediana")` only for people near it; do not ask for a second one. Do not add a second camera-shake path: extend `SACUDIDAS` if a pattern is missing.
