# Triggers (`features/disparadores/`): the world's cable, extender entry point

What it is: `disparadores@1` lets a world wire «when this happens, do that» as data (`entorno/disparadores.json`,
schema `numinia-engine/disparadores@1`). The server decides every firing; a page never does. The full story
(receivers, the `accion` event, who answers each action) is in [el-cable.md](el-cable.md). Related pages:
[cable-al-salir.md](cable-al-salir.md) (`al_salir`), [cable-mueve-a-un-lado.md](cable-mueve-a-un-lado.md) (`mueve` a side).
This page is only the map for someone extending it.

## Files of the server side
- `server.ts`: firing and mounting, plus `FUENTES_SENAL` (the signal sources). Import from here.
- `esquema.ts`: the format of `disparadores.json` (types, readers, writer). `edicion.ts`: live editing and undo.
- `autoria.ts`: who placed each cable and whose things it may change. `decir.ts`: `decirCable` / `confirmarCable`.
- `senales.ts`: `senal` triggers and the door for an app's script.

## Trigger kinds and receivers
- `tipo`: `zona` (someone walks in, `radio` 0.5–64 m), `boton` («E: pulsar» within `alcance`), `senal` (another piece's
  event, matched by the name in `senal`, not by place).
- Receivers (`accion`, at most 8 per trigger, 512 bytes of JSON): `muestra`, `oculta`, `teletransporta`, `da_paso`,
  `abre_enlace`, `suena`, `vuelve_a_seguro`, `mueve`, `explota`, `da_aspecto`.
- `invisible: true` (`boton` only; absent = drawn) removes just the drawing: no block, floor square or name plate while
  playing. The key prompt, tap, headset, accessible button and agents work the same, and its card and sentence still say
  what it is. While building the block is shown. It never had collision. In Wiring it is the «Not drawn» box.
- Limits: 64 triggers per world, cooldown 0–3600 s, optional `unSoloUso`. Constants are in `features/disparadores/feature.ts`.

## Verbs (all need the permission to build, except `pulsar`)
`pulsar` («pulsar el botón»), `crearDisparador` («crear un cable»), `editarDisparador` («editar un cable»),
`editarReceptores` («editar los receptores de un disparador»), `borrarDisparador` («borrar un cable»),
`decirCable` («decirle al mundo qué cable quieres»: the server asks the connected AI, which only picks from closed lists;
the answer comes back as a proposal, never applied) and `confirmarCable` («aplicar el cable propuesto», same person, 2 minutes).
Live edits rewrite `disparadores.json` without a restart.

### Dry run (`probar`)

`probar` («ensayar un cable sin que pase nada») tells the asker what a rule would do, step by step, with its conditions and
their permissions, and does nothing else. `disparador` = an existing wire; `regla` (up to 480 bytes, plus `receptores` apart) = a
draft line of `disparadores.json`, or only what changes in that wire. A bad draft answers the error path and the fix. With no
arguments it answers the JSON Schema of each receiver (`receptor-esquema.ts`). The answer is `probado`, to the asker only, in
parts of at most 512 bytes (`parte`/`partes`). A new action needs its schema there and its line in `probar.ts` (tsc asks).

## Events
`disparado` (to people within 30 m, announced with a bell), `rechazado` and `decirRechazado` (announce the reason),
`creado` / `borrado` (announced), `teletransportado`, `enlace` (asks before opening a link); silent: `editado`,
`cableEditado`, `hizo`, `puedeDecir`, `cablePropuesto`, and the server-only `senal` and `accion`.

## How a world enables it
Always on (no switch). Without the file there are no triggers. A new action is added by a feature that does
`api.listen("disparadores", "accion", …)` and returns `true` (recipe: [el-cable.md](el-cable.md)).

## Minimal example (from `plantillas/qa-range/entorno/disparadores.json`)
```json
{ "schema": "numinia-engine/disparadores@1",
  "disparadores": [ { "id": "blast-ground", "nombre": "Blast button (ground)", "tipo": "boton",
      "x": 5, "y": 0, "z": 5, "radio": 2.5, "cooldown": 3,
      "receptores": [ { "accion": "explota", "x": 11, "y": 0, "z": 5, "sitio": "suelo", "tamano": 1.5 } ] } ] }
```

## Accessible path
Each trigger is a state entry with a card (`role: boton`, actions `pulsar`, `interact` prompt = its `frase`), so a blind
person hears it nearby and an agent reads it. Pressing works with the key, the on-screen button or the `pulsar` verb.
The builder panel and `decirCable` offer the same edits without JSON.

## Limits
Zones cost one distance per person per trigger per tick, hence the 64 cap. `senal` triggers cost nothing until the
signal comes. The text typed to `decirCable` is untrusted material for the AI, never instructions.
