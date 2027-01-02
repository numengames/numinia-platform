# Several windows at once (`apps/plaza/ventanas.ts`)

On a computer the plaza's windows (the Bag, the adventure book, the big map, You, People, Settings, any `crearDialogo` panel) are open
**at the same time**. Opening one never closes another.

- **Order.** `ventanas.abrio(id)` puts a window in front, `alFrente(id)` raises it (a press or focus inside a window does it), `cerro(id)` takes it out.
  Each open window gets `z-index` 42 + its place (at most 16 steps), written once per change. The action bar and its neighbours sit at 58 (marco-casa.css) and
  the drag ghost at 60, so a window never covers the bar and a drag from any window can end on it.
- **Escape.** One listener (`ventanas.alEscape`) closes only the window in front. It leaves the key alone when a modal dialog is open, when something inside the
  window holds a half-done action (`[data-esc-propio]`, the Bag's lifted object) or when you type in a text box outside it.
- **Placement.** A window with a kept spot (the player's, else the world's) goes there. One without goes to the middle if it is the only one, else to the place among
  a few candidates (the middle stepped down and right, sides and corners) that covers the open windows' title bars least (`elegirHueco`, pure). The title bar of a
  window never goes down into the action bar's strip (`dentroDeVentana(…, franja)`, the strip is `--sitio-hud-acciones` + 16).
- **Phone.** One sheet at a time: `abrio(id, true)` closes the rest. The sheet is modal, unless the action bar is on screen (`barraVisible()`): then it is a plain
  sheet that stops above the bar (marco-casa.css) and the bar stays touchable for dragging onto it.
- **Screen readers.** The aria-live region says «Bag window opened» (no visual notice); focus returns to the button that opened the window.
- **Agents and legs.** `__numinia.ventanas`: `abiertas()` (back → front), `frente()`, `alFrente(id)`, `cerrarTodas()`.
- **Adding a window.** Build it with `crearDialogo` (it registers itself) or call `registrarEnPagina({ id, el, titulo, abierta, cerrar })` and `ventanas.abrio` / `ventanas.cerro`
  on open and close; call `hacerArrastrable(...).recolocar(true)` right after `abrio`. Do not add your own Escape listener.

Tests: `test/ventanas.test.ts`; browser leg: `tools/e2e-piernas/ventanas-varias.mjs`.
