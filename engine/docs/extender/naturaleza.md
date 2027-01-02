# Naturaleza (N4): relieve, árboles y hierba que enciende un fichero

`features/naturaleza` es la pieza más corta de copiar para «el servidor solo guarda y manda un fichero del mundo; la página construye»:
`MUNDO_DIR/naturaleza.json` (`numinia-engine/naturaleza@1`: `activa`, `semilla`, `tamano`, `plaza`, `densidad: { arboles, hierba }`,
`estanque`, `paleta`; todo opcional, claves de más rechazadas con cómo arreglarlas) → `features/naturaleza/server.ts` lo valida (si está mal, lo dice en
el log y el mundo sigue plano) → la página llama a `view.naturaleza.aplicar(datos)`. Sin el fichero no cambia nada. Detalle, números y
la advertencia de que aún no hay colisión con el terreno (N5): `docs/NATURALEZA.md` sección N4.

## From llms.txt: Naturaleza (N4), summary (moved verbatim)

Naturaleza (N4): features/naturaleza + packages/render/src/naturaleza — a world's `naturaleza.json` (naturaleza@1: activa, semilla, tamano, plaza, densidad {arboles, hierba}, estanque, paleta verano|otono|primavera; all optional, wrong keys rejected with the fix) turns on seeded low-poly terrain + trees + grass + pond as ONE piece (`view.naturaleza.aplicar`), hiding the flat ground only while on; without the file nothing changes; no terrain collision yet (N5). docs/NATURALEZA.md.

## Fauna only: the birds over a world's own floor (`fauna.solo`)

A world that already has its floor (a GLB, a plateau, the espacio base) can ask for the existing birds, butterflies and fireflies and nothing of
the nature's ground: `naturaleza.json` → `{ "schema": "numinia-engine/naturaleza@1", "fauna": { "solo": true } }` (also `densidad`, `especies`).
With `solo` the page builds only the fauna group (≤ 3 draw calls): no terrain, trees, grass or pond, the flat ground is not hidden, no
atmosphere/fog/sky change, no collision mesh (`terrenoDelEstado` and `pideTerrenoElEstado` skip it, so the instance and the client keep the
world's own floor). The animals follow y = 0, or the espacio base's relief when it is on. `estanque` is forced to false. `solo` with
`fauna.activa: false` is refused (it would draw nothing). Test: `test/naturaleza-solo-fauna.test.ts`. Gap: a floor that is neither flat at
y = 0 nor the base (a GLB with a raised floor) is not sampled: birds keep their normal altitude over y = 0.
