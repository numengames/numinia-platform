# Standing figures (`view.figura`): a creature drawn as a person, not as a block

A feature that owns a thing at a place may ask the page to draw it as a **figure**: a house avatar (a CC0 VRM of `activos/avatares/catalogo.json`)
standing still where the thing is. First user: the training dummies of `features/lucha` (live QA 2026-12-10: «que sean muñecos de verdad»).

- **Asking** (feature side, `packages/feature` `FiguraVista`): `view.figura(key, { avatar, x, y, z, ry, alto }, listo?)` → `true` once it is DRAWN, otherwise `false`
  and the feature draws its own stand-in (the lucha block) and asks again when `listo` fires (the file arrived or failed). `view.figura(key, null)` takes it away.
  `view.figuraGolpe(key)` makes it lean back for 0.4 s (a feature asks only with «reduce motion» off). A view without `figura` answers nothing: the block stays.
- **Which avatar**: `features/lucha/figuras.ts` maps a species to a catalogue id (`muneco-entrenamiento` → `skelly`, `muneco-armadura` → `polybot`). Nothing about the
  creature changes: the sheet's box is still the hit volume, armour and blows are the server's.
- **Size**: `alto` is the top of the head in metres (the sheet's box height); the page scales the model so its head bone reaches it (`figuras-medidas.ts`, pure).
- **Cost**: the heavy half (`packages/render/src/figuras.ts`) is a dynamic `import()` fetched with the first figure asked for (`figuras-vista.ts`), so a world with no
  figure downloads nothing. A figure is posed once (arms down, fingers relaxed), compiled before it is shown, and nothing runs per frame while it stands.
- **Failure**: no file, `?sinavatares`, no head bone or a model over the triangle limit → `false` for ever: the block. It never blocks a blow.
- **Checks**: `test/figuras-muneco.test.ts` (the asking, the pure rules, licences, the QA Range round figures), `tools/e2e-piernas/figuras-muneco.mjs` (real page: both
  figures drawn, on their dummies; `view.figuras.contar()` / `dibujadaDe(key)`).
