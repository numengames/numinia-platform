# colocar — choose where an activity goes (darts board, fishing pond, what comes next)

One shared piece (rule R-1). A person who may switch pieces on says WHERE; the server validates the spot and saves it in the world's own file.

| What | Where |
|---|---|
| The verb `colocar {sitio?, x, z, rumbo?, conRumbo?, aqui?, nuevo?}`, declared by `dardos` and `pesca` (`spoken`: «colocar la diana» / «colocar el estanque»), events `colocado` (announce: the sentence) and `permiso` (silent: may this person place) | `features/colocar.ts` (`intentColocar`, `eventoColocado`, `eventoPermiso`) |
| Who may: the same permission as the switch (`puedeInterruptor`: director or owner); refused text says so | `features/colocar.ts` |
| Pure rules: `validarSitio` (inside the world, ≥ 1.2 m from any person, ≥ 6 m from another activity of any piece, flat ground when the height is known), `delanteDe` («here» = 3 m in front, facing you), `idLibre` | `features/colocar.ts` |
| Saving: `guardarEnMundo` into `dardos.json` / `pesca.json` (only `sitios` changes); no folder = lasts until restart. No site yet → the first is created; `nuevo` creates another; `sitio` moves that one; a board in use is not moved | `instalarColocar` in each piece's server |
| Page: nothing fixed on the screen. «Place / Move …» is a button under the piece's row in the «Features» window and a row («Choose spot») in the VR menu's settings, only while the piece is on and the server said `permiso` (`opciones()`); the hint shows only while placing. Ring on the ground follows the pointer (green fits, red does not); click or tap confirms, Esc cancels; VR: controller ray + trigger, B cancels; no gesture: «Here, in front of me» or Enter | `apps/plaza/colocar.ts` (lazy chunk), `view.marcaColocar` in `packages/render` |
| A client sends a point from ANY source (pointer, ray, a thrown capsule later): `dardos.colocar(x, z, o)` / `pesca.colocar(...)`, or `colocarAqui(mira)` | `features/*/client.ts` |

Add another piece: spread `intentColocar` and the two events into its feature, call `instalarColocar` in its server with its sites, add one entry to `piezas` in `cargarColocar` (`apps/plaza/main.ts`). A world without the data behaves as before (the house board and pond stay). Tests: `test/colocar.test.ts`, `test/colocar-pagina.test.ts`. QA steps: `colocar-pc`, `colocar-aqui`, `colocar-rechazo`, `colocar-vr` in `packages/server/src/qa-pruebas.json`.

Acceptance (a world whose only change is the data): in a world with `funciones.json` leaving `dardos` on, a director opens «Features», presses «Move the dartboard» and clicks the ground: `dardos.json` in the world folder now holds the new `x`, `z`, `rumbo`.
