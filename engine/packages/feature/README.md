# feature

The plug for game features (J7): `defineFeature` (a declaration: intents, events, shared state, each
field described by a schema), the catalog every client receives on join, the schema codec on the wire,
and the two runtimes that host the features: `ServerRuntime` (inside the instance) and `ClientRuntime`
(inside the client session). Accessibility is part of every declaration (V1): `spoken` verbs, `announce`
events, `state.card` things; `announcements`, `cards()` and `view.announce` on the client (a card whose name is empty is decoration and is not listed). Permissions (H1): `api.puede(entity, "construir")` — the server decides (the world's roles, H3; `MOTOR_CONSTRUIR` only seeds a new world); `api.limitar(fn)` narrows that answer for every feature at once and never widens it; `api.atadura(entity)` keeps the question for work done later. Things with a model: `view.place` / `view.here`. Each state entry is encoded once and resent to whoever enters. How to add a feature: `docs/EXTENDER.md`.
Things used from close by (J4): `state.card.interact` (verb, prompt, reach, key field), checked by `defineFeature`;
`api.within(entity, key)` on the server, `features.reachable(x, z, y?)` / `features.use(feature, key)` on the client,
`view.tag` (a name over a thing). Reach minds the height when the thing's state has a `y`: the player's feet within
`ALCANCE_ALTURA_M` (2.5 m) of it (`alAlcanceEnAltura`); things without `y` are in reach at any height. `api.position`
gives `{ x, y, z }`. An adventure's text files (J5): `api.aventura(carpeta)` (server `AVENTURA_DIR`).

- **Where each thing is (`src/`):** `index.ts` is the door (it re-exports; importers use it) and keeps the field rules of
  `defineFeature`. `declaracion.ts`: what a feature declares and its checks · `topes.ts`: the fixed limits · `puntos.ts`:
  `transformarPuntos` · `catalogo.ts`: the catalog and the bytes on the wire · `servidor-api.ts`: `ServerHost`, `ServerApi`,
  `ServerPart` · `servidor.ts`: `ServerRuntime` · `cercania.ts`: `NearIndex` · `fusionar.ts`: joining one person's data ·
  `cliente.ts`: `ViewHooks`, `ClientApi`, `ClientRuntime`.
- **What moves the simulation (`afecta`):** solid things are seen in the state's values. A feature whose state feeds another
  table of the simulation declares it: `afecta: "pads"` (jump pads: every set or delete) or `afecta: "solidos"` (a switch over
  the solid boxes: a set that changes an entry, or a delete). Without it the instance does not rebuild that table, and nothing
  can tell at load: the simulation picks its entries by feature id (`packages/sim`).
- **Names some features:** `enlace-apps.ts`, `enlace-ficha.ts` and `enlace-funciones.ts` find one part each by its id
  (`disparadores`, `ficha-mundo`, `funciones`), and `avisos-en.ts` holds English notices keyed «<feature>.<event>». Renaming
  one of those features means changing these files too.
- **Does not:** Import any feature (they live in `features/`), touch the simulation or the fingerprint, draw
  (the page lends it `ViewHooks`), open sockets (the instance and the server carry its bytes).
- **Depends on:** core, schema, net (rule: `tools/layers.json`)
- **Tested by:** `test/feature.test.ts`, `test/accesible.test.ts`, `test/objetos.test.ts`, `tools/e2e.mjs` (gesture and objects legs)
- **Files (H9):** `api.activo(sha256, ext = "glb")` — is there a file `/a/<sha256>.<ext>` on this server (the house
  library or a builder's upload)? Read-only; the composition answers it (`InstanceOptions.activo`). Tested by `test/subidas.test.ts`.
- **Main API:** `defineFeature`, `serverPart`, `clientPart`, `buildCatalog`, `ServerRuntime`,
  `ClientRuntime`, `ServerApi` (`on`, `emit`, `state`, `route`, `onJoin`/`onLeave`/`onTick`; J3: `listen` to hear
  another feature's event on the server, scope `"server"` = no page hears it, `visible` = who a player's page draws),
  `ClientApi` (`on`, `send`, `state`, `action`, `view`; J3: `view.nameTag`, `view.bubble`), `escapeHtml`
- **Limits (v1):** intents rate-limited per player (default 4/s, burst 8) and queued until the next
  tick (≤ 32 per player); events scoped `to` one player, `only` a list of players (J3b; `silent` = listeners do not hear it again), `near` a player or a point (default 32 m) or
  `all`; shared state is sent to everyone (area-of-interest scoping is J9); text fields ≤ 512 bytes;
  client → server messages ≤ 1,024 bytes (WebSocket limit); POST bodies to feature routes ≤ 4 KB.
- **Settings (N2):** `ajustes?: AjusteDecl[]` in a declaration (≤ 16, validated like the rest: a bad one refuses the
  feature, with its path); format, validation and the `requiere` grammar live in `src/ajustes.ts`; the page reads a value
  with the view hook `ajuste(id)`. Page side only: nothing new on the wire or in the catalog.

## Details moved from llms.txt

These clauses were in the one-line `llms.txt` bullet for this package and are kept here verbatim.

- The plug for game features: `defineFeature` (intents, events, shared state, all by schema; accessibility built in: `spoken` verbs, `announce` events, `state.card` things — refused otherwise; S4: `state.persist` and a server-only `store` survive restarts; J9: state set with `at` is a thing in the world that reaches only players within `state.radius`; H1: `api.puede(entity, "construir")` asks the server for permission, `view.place` draws a model by its sha256, a card with an empty name is decoration; H9: `api.activo(sha, ext)`; J3: `api.listen` hears other features' events, scope "server", `api.visible(entity)`),
