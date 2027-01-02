# Change your look in mid-game (PZ3)

A person changes how they look while playing: from a **wardrobe** (a thing in the world: «E» and pick), by stepping into a
**dressing zone** (they wear its look while inside, or for some seconds), by an **order** from whoever directs, or from the cable
(`da_aspecto`). **The server decides**: the page only asks. Nothing here touches the simulation, its fingerprint or the sim wire format.

## What the world says (`entorno/aspectos.json`, schema `numinia-engine/aspectos@1`)

```json
{ "activa": true,
  "aspectos": [{ "id": "dos" }, { "id": "tres", "nombre": "Red three" }],
  "armarios": [{ "id": "a1", "x": 10, "z": 10, "radio": 1.2, "etiqueta": "Wardrobe", "aspectos": ["dos"] }],
  "zonas":    [{ "id": "z1", "x": 30, "z": 10, "radio": 3, "aspecto": "tres", "segundos": 0 }] }
```

- A look is **an avatar the world already lists**: a house avatar (`activos/avatares/catalogo.json`, by id) or one of the world's own
  (`entorno/avatares.json`). Any other id is left out with its path and how to fix it, never thrown. A world's own avatar passes the
  same licence test as a person's own (`api.avatarPropio`, plus `api.activo`): this piece never bypasses it.
- A wardrobe offers every look, or the ones in its own `aspectos`. A zone gives one look; `segundos` 1–3600 ends it by itself even if the
  person stays; 0 = while they stand in it.
- No file = the piece is off: no state, no per-tick work, every person as they were (fingerprint unchanged).
- Limits: 16 looks, 32 wardrobes, 32 zones, radius 0.5–12 m (`ASPECTOS_MAX`, `ARMARIOS_MAX`, `ZONAS_MAX` in `feature.ts`).

## The switch (R-1)

Features → «Change look». Same permission as the other pieces (who directs or rules). The first time, with no file, a wardrobe appears 2 m
beside who turns it on, with the avatars the world lists. Off: everybody gets their own avatar back at once and the file keeps the list.

## How it works

1. The person asks (`cambiar` at a wardrobe within 2.5 m, or steps into a zone, or `dar`, or the cable).
2. The server checks: the piece is on, the look is in the list, the wardrobe offers it, the person is not an AI (an AI's body is fixed by the world).
3. It sends the **trip light** (EFX3's blink, `destello` `sale`) to people within 40 m; 0.4 s later it tells `features/avatar` to dress the
   person (`viste`, server-only) and sends the `llega` half. Never to everyone.
4. `features/avatar` keeps the person's own choice in its store and shows the look as the same shared state it already uses; the page
   draws it with the code that draws a chosen avatar. The swap keeps the old body until the new model is loaded (no capsule frame, no hitch).
5. A temporary look (zone, `segundos`) ends with `desviste`: their own avatar comes back.

## For an agent

- Every wardrobe and zone is a card in `state` (`Armario · cambia tu aspecto`, with the look names; `Zona de disfraz`).
- Verbs: `usar` (open a wardrobe → event `menu` with `id=name|…`), `cambiar` (`cosa` = the wardrobe, `aspecto` = a look id or `propio`), `volver`
  (own avatar again), `dar` (who directs: `aspecto`, `a` = a name or `todos`, `segundos`), `encender`.
- Events: `cambia` (to you: «Ahora eres …»), `vuelve`, `destello` (area of interest), `rechazado` (why).

## The cable

`da_aspecto` with `aspecto` = a look id (or `propio`): dresses **whoever caused the cable** (a button, a zone, a mission step). It appears in
the editor, in the sentence («viste a quien lo causa con el aspecto …») and in the voice tool. A look the world does not list changes nobody
and is said in the log.

## Tests

`test/aspecto.test.ts`: the allowed list, the wardrobe, zones (timed too), orders, the cable, the switch, off, the fingerprint.
Browser leg: `tools/e2e-piernas/aspecto.mjs` (two tabs: A uses a wardrobe, B sees A's new look).
