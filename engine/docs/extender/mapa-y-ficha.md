# Map and player sheet (J5)

Detail moved out of `llms.txt`, which keeps one short pointer to this page. Nothing was changed in the text below.

## From llms.txt: Map and player sheet (J5) (moved verbatim)

Map and player sheet (J5): apps/plaza/mapa.ts, ficha.ts; arithmetic packages/client/src/mapa.ts; top-down picture packages/render/src/cenital.ts.

## Place names per language, labels that do not overlap (MAP2)
- `mapa.puntos[].nombre` in `ficha.json` is a text or `{ "en": "Main Square", "es": "Plaza Mayor" }` (at least one language, 60 characters each). The page shows the person's language and falls back to the text it has (`Punto.nombre` = English, else Spanish). A bad name object is left out with an error that says the shape (`leerMapa`, never throws).
- On the big map, when two place names would overlap, `etiquetasVisibles` (pure, `packages/client/src/mapa-interes.ts`) keeps the heavier one (zone first, then the nearer to you); the other stays as its marker and its name shows under the pointer, on keyboard focus of its row in the list, or once picked. One pass per redraw. The list beside the map holds every place by name for keyboard and screen readers.

### Your name on your sheet
The sheet and the HUD card show the name others see for you (`chat.miNombre()`: the server sends your page its own `nombre` event). «Change name»
(`apps/plaza/ficha-nombre.ts`) sends the order `/nombre`: the server cleans it, keeps it with your identity and answers; the field closes only when the
new name has arrived. In a headset or without the sheet, the same order works from the chat.
