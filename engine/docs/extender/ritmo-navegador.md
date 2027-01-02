# Frame pacing diagnosis (FPS1): what the browser delivers, in the pulse

Question it answers: a strong PC shows ~30 fps while the engine asks 120 and the draw costs 2.7 ms. Who holds the rate: the
engine, the browser, the display, the GPU? It only **measures and says**; it never changes a cap, a quality tier or the pace.

## What it does
- `packages/render/src/ritmo-navegador.ts` (pure, no three.js). `sondearRitmo` reads 120 raw `requestAnimationFrame` intervals with a
  callback that draws nothing (a probe of its own, so the engine's cap, rest rate or battery mode do not shape the number).
  `veredictoRitmo` is the rule; `medirIntervalos` gives fps / p50 / p99 / worst / fastest.
- `apps/plaza/ritmo-pagina.ts` (loaded after the first frame, a dynamic import: nothing in the first load). First probe 3 s after the
  first frame, then every 30 s **while the page is visible**; a hidden page measures nothing. Between probes nothing runs.
- Environment read once per probe, no permission asked: `screen.refreshRate` only where a browser has it, iframe or not, `devicePixelRatio`,
  canvas size, `prefers-reduced-motion`, `(update: slow)`, `requestVideoFrameCallback` present.

## The rule (first match wins; the pulse carries the number of the rule)
1. no probe yet → `sin-datos` · 2. page hidden → `oculta` ·
3. the engine draws well below what the browser offers (< 80 % of min(browser, its ask): rest, battery, its own cap) → `motor`;
   otherwise the browser delivers ≥ 85 % of the ask → `ok` ·
4. below that and the draw cost fills the frame (≥ 80 % of the interval) → `cpu` ·
5. very uneven intervals (p99 > 1.6 × p50) → `irregular` ·
6. a steady lower rate with the engine idle most of the frame → `pantalla-o-gpu`: the cap comes from outside the engine (display at a lower
   rate, compositor, power saving, or a GPU that cannot be told apart from them with a CPU-side cost). The text says «cadencia fija de N
   cuadros/s» when the rate is about half a usual display rate. Draw cost is the CPU side of the frame; a GPU-bound page can hide in rule 6.

## Where it shows
- Session log, kind `pulso`: `ritmo { fps, p50, p99, peor, min, hz?, causa, regla, texto }` and `ritmoEntorno` («iframe dpr2 1920x1080 rm rvfc»).
  `texto` reads «el navegador entrega N cuadros/s (pantalla ~H Hz); el motor pide M; el dibujo cuesta D ms → causa».
  Old pages send none of it (all optional). `npm run sesiones` reads the files as before.
- Live meter (`?medidor`): one line under the meter line (wide screens only).
- `__numinia.ritmo.medir()` (a probe now), `.ultima()`, `.veredicto()`.

## Limits
Measured in a real browser only; a headless run is a smoke value. The probe runs while the engine draws normally, so a GPU that blocks the
engine's own frames may slow the probe too (that is what rule 6 cannot split from the display). Display Hz is unknown unless the browser
offers `screen.refreshRate`.
