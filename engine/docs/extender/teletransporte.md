# Teletransporte (v1, N16): go next to someone, to a map site, or to a photo's place

`features/teletransporte` takes you somewhere in the same world with a beam of light. The server decides: same
world, a free spot with no solid, at most one trip per `ESPERA_S` (10 s). Declaration
`features/teletransporte/feature.ts:teletransporte`, server `features/teletransporte/server.ts:crearTeletransporte`,
page controller `features/teletransporte/client.ts:crearCliente` (the page's `viajar`).

## Turning it on
- The piece is always plugged in (`features/servidor.ts`) and **on by default**: going next to others works with no file.
- **Two switches, both must be on.** (1) The world's own flag: whoever owns, administers or directs sends `permitir {si: false}` or types
  `/teletransporte no`; it is kept in the store (`activo`, file `datos/teletransporte.json`) and travels in the zip. (2) The Features switch
  (SW1, R-1, next section).
- Appear at a photo's place (link `#foto=`): off unless `entorno.json` says `"aparicionFoto": true`
  (`features/entorno/esquema.ts:leerAparicionFoto`, read by `features/teletransporte/server.ts`; a wrong value is logged and means off).
- Example (both examples were loaded through the real `FileStorage` and server part when this page was written), pasted into the world's `entorno.json` next to its other keys, and an off switch file `datos/teletransporte.json`:
```json
{ "aparicionFoto": true }
{ "schema": "numinia-engine/datos@1", "feature": "teletransporte", "version": 1, "state": [], "store": [["activo", false]] }
```

## The Features switch (SW1, R-1)
**Funcionalidades › «Funciones de este mundo» › «Ir junto a otros»**, the verb `poner {funcion: "teletransporte", activa}` of `funciones`
(`features/funciones/feature.ts:FUNCIONES`), or `funciones.json`:
```json
{ "schema": "numinia-engine/funciones@1", "teletransporte": false }
```
- **On by default.** No `funciones.json`, or a file that never names `teletransporte`, behaves exactly as before
  (`features/funciones/feature.ts:encendida`).
- **Off:** `ir`, `punto` and `foto` are refused with «Ir junto a otros está apagado en este mundo. Quien construye lo enciende en Funcionalidades ›
  Funciones de este mundo › Ir junto a otros.» (event `viaje`, or the chat line); a trip to a person already in the light when it goes off is
  refused at landing with the same line, so nobody moves (map and photo trips already in the light finish). The state entry `mundo` keeps the
  field `activo` the pages already read: it is now «the world's flag AND this switch», so no page code changed.
- If the world's own flag is on but the Features switch is off, `/teletransporte yes` answers with the same refusal (it says which switch is
  off); `/teletransporte` alone reports «off». Tests: `test/funciones-sw1.test.ts` (teletransporte case).

## Verbs (intents)
- `ir {quien}` (1/s, burst 2; «ir junto a alguien»): `quien` is an entity number from the list. Refusals (answered as `viaje`): off,
  `Ya estás contigo.`, `Ya vas de camino.`, `Espera <s> s para volver a viajar.`, `Esa persona ya no está conectada…`,
  `<nombre> no se deja encontrar ahora.` After the light (`DESMATERIALIZAR_TICKS` = 12 ticks, 0.6 s) you land on the first free
  ring of `JUNTO_M` (1.2, 2, 3 m) around them; if they left or there is no room you come back where you were.
- `gente {}` (0.5/s, burst 3; «ver quién está conectado»): the list as `persona` events, up to `GENTE_MAX` (100); only people with an identity who let themselves be found.
- `encontrable {si}` (1/s; «dejarte encontrar o no»): `false` hides you from lists and from `ir` (stored by identity, `oculto:<id>`).
- `punto {x, z, nombre}` (0.5/s, burst 3; «ir a un sitio del mapa»): your own height, free spot within rings 0/1/2 m, retried from `PUNTO_ALTO_M` over you for relief.
- `foto {x, y, z}` (0.2/s, burst 1; «aparecer donde se hizo la foto»): only if the world allows it, once per visit, in the first `FOTO_VENTANA_S` (30 s); does not start the 10 s wait.
- `permitir {si}` (1/s; «permitir o no ir junto a otros»): needs `api.puede` `ajustar` (`manage-organization`) or `dirigir`
  (`manage-rituals`), `packages/server/src/roles.ts:ACCION_PERMISO`; else `Encender o apagar… es de los dueños, la administración y quien dirige.`
- Chat orders (same checks): `/ir [nombre]` (no name = who is here), `/teletransporte sí|no`, `/encontrable sí|no`; the answer
  is the server-scope event `aviso`, shown only to who typed it. Refusal texts are in `server.ts:TEXTOS_TELETRANSPORTE`, English and
  Spanish; the world's `idioma` (ficha.json) picks, an unknown one reads English.

## Events (who receives them) and state
- `sale` / `llega {quien, nombre, x, y, z, variante}` to everyone within `VER_M` (48 m) of the traveller (announce «<nombre> se va / aparece en un haz de luz»,
  sound `magia`); `variante` (0-2) is still chosen by the server and sent; the look (below) no longer depends on it.
- `viaje {ok, texto}` and `persona {…, huella}` only to the asker; `permiso {puede, encontrable}` on join, identify and role change (silent).
  `huella` = `feature.ts:huellaDe`, a 16-hex tag of an identity that cannot be reversed (the page's friends list).
- State: one key, `mundo` = `{activo, foto}` (`MUNDO`), not persisted as state. It has **no card**: it puts nothing in the world.

## Accessible path
Every verb has a `spoken` name; every event an announce or `silent`. Keyboard: «Gente» panel (key `gente`, Tab; `apps/plaza/gente.ts`),
the chat orders (also in VR), the map's «Ir» button (`apps/plaza/mapa.ts`, wired in `apps/plaza/main.ts` to `irAPunto`), the zone buttons (`apps/plaza/espejo.ts`) and, in a headset, the wrist menu's «Ir a su lado» (People) and «Ir» (Nearby) buttons (`apps/plaza/xr-menu.ts`, `docs/extender/vr-mandos.md`). Agents and tests: `viajar.pedirGente / ir / irCon / irAPunto / permitir`.

## The look (EFX3: what others see, what the traveller sees)
Render only; the server and the sim do not know it. The clock lives in `packages/render/src/teletransporte-politica.ts` (plain numbers, tested), the
drawing in `teletransporte-luz.ts` (fetched with the first trip; a world that lets people travel preloads it when the `mundo` state arrives).
- **Others** (everyone within `VER_M`, the traveller too): at `sale` a ring on the ground and a crisp column (dark edge, mint band, cream core: flat
  colours, no additive glow) rise, and the body narrows to a vertical line in 180 ms (`SALE_S`), then is hidden; at `llega` the same column and ring
  appear and the body grows from the line in 220 ms (`LLEGA_S`), back to exactly scale 1. A few crisp sparks on tiers A–C. The two moments are
  `DESMATERIALIZAR_TICKS` (0.6 s) apart, so the whole look takes 0.82 s (never over `TOTAL_MAX_S` = 1 s). The narrowing is a scale the view puts on the
  avatar for the frame and gives back (`index.ts antesDelCuadro`), so nothing is stored on the avatar.
- **The traveller**: a blink to dark (out 120 ms, held while the server moves them, back 200 ms): a black quad written in clip space, so it works
  on a screen and in both eyes of a headset, with no camera. The body is hidden in the dark. The camera never flies across the world.
- **«Reduce motion»** (`opts.movimientoReducido`): the body is cut (no narrowing), the ring and the column only fade (no growing, no sparks); the traveller
  still gets the fade to dark (a fade, not a flash). The announcement and the sound (`magia`) are unchanged and always there.
- **Cost**: nothing per frame while nobody travels; the pool holds at most `LUCES_MAX` lights (A 6, B/C 3, D none: tier D still narrows the body and blinks,
  it draws no light). Every way of going somewhere (next to someone, `/ir`, a map site, the mirror's zones, a photo's place, back to a site) is the
  same `sale` / `llega` pair, so they all look the same.
- Check: `view.teletransporte.estado()` → `{activas, lanzadas, saltadas, ocultos, estrechos, oscuro, max, cargada}`; leg `tools/e2e-piernas/teletransporte.mjs`.

## Out of scope
Saved friends and going to people offline, another world, a trip that skips the 10 s wait, per-person permissions beyond `encontrable`.

## Tests
`test/teletransporte.test.ts` (list, `ir`, no room, chat, off switch, photo, map site, relief, the look: timing, narrowing, blink, reduced motion), `test/espejo-teletransporte.test.ts`
(zone jumps through `punto`). Guard on these citations: `test/docs-extender-citas.test.ts`.
