## Loading screen «viaje» (EFX1)

While a world loads, the page shows a journey instead of a still card: either a **jump** (stars that stretch into lines as speed builds)
or a **portal** (a turning spiral), in the world's two colours, with «Loading», the world's name (or the owner's phrase) and the count of
pieces underneath. When the world is whole: a short acceleration (380 ms), a flash from the centre with a dark ring (60 ms) and the fade
(400 ms). At 8 s a line says it is taking longer than usual.

### The owner's choice (a switch, no code)
Entorno drawer → the world's settings form (the same one as title, picture, avatar and people limit; only who may change them sees it):
**Loading screen** (the house one / jump / portal), two colours, and a phrase of up to 40 characters (empty = the world's title).
It is saved in the world's card, `aventura/ficha.json`, key `viaje`, so it travels with the world folder and its zip (no new file kind):

```json
{ "viaje": { "estilo": "portal", "colores": ["#efa517", "#a6dad5"], "frase": "Torre de la luna" } }
```

No `viaje` = the house's jump in amber `#efa517` and turquoise `#a6dad5`: every world gets the new screen.
Validation (`packages/schema/src/viaje.ts`, `validarViaje`) returns a `Result` with the path of each problem
(`viaje.estilo`, `viaje.colores[1]`, `viaje.frase`); it never throws. A bad value in the file is reported by `validarFicha` and the screen
falls back to the house's, never to a broken one.

### How it paints before the world data arrives
- The screen is plain HTML + CSS in `apps/plaza/index.html` and a small inline script (one canvas 2D loop), so it runs with the first byte.
- The page server (`pagina.ts`, callback `viaje`) writes the world's choice into the first paint as `data-v="estilo,#c1,#c2"` and the phrase
  into the screen's name; `/status` also carries `viaje` (`viajeDeFicha`) for clients that read it later.
- `apps/plaza/carga.ts` writes the real progress to `data-p` (0…1, never backwards) so the journey follows the real load for every world.
  `ocultarCarga` writes `data-l` (the arrival moment), waits `LLEGADA_MS` (440 ms) and then fades.

### Phones stay cool, reduced motion, access
- One loop, at most one frame per 30 ms, only while the canvas is on screen; when the screen hides the loop ends and the canvas memory is released.
  A world with its own picture, or the mesh variant, has no canvas on screen and costs nothing.
- Reduced motion: one still picture (stars as short lines), no loop, no flash; the screen just fades.
- The canvas is `aria-hidden`; the words are a status line (name, pieces, and the 8 s notice), in Spanish and English.

Tests: `test/viaje.test.ts`.
