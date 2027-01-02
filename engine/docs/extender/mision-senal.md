# A quest sends a signal to the cable (`senal`, `senal_inicio`, `senal_final`)

**Card**
- **What it is:** any quest (`mision@1`) can name a signal when it is accepted, when one of its steps is done and when it is completed.
  The cable (`disparadores`) hears it and fires every trigger of `tipo: "senal"` with that name: show or hide a thing or a person,
  teleport the person, give a step of another quest, play a sound, move a mover.
- **How a world turns it on:** write the names in `aventura/misiones/<id>.json` and one `senal` trigger per name in `disparadores.json`.
  No names in the file = nothing is sent, no cost, the fingerprint does not change. No switch.
- **What the player sees:** only what the receivers do (a walkway appears, a door opens), and the receiver's own announcement.
  The quest still announces its step as always. What `muestra`/`oculta` change is shared: everyone sees it, and it is
  still so after the server restarts (a thing: its saved state; a person: a `v:<id>` entry in the `pnj` store).
- **Accessible path:** no new verb or screen. The effect goes out through the receiver's card and announce; an agent sees the thing appear in its perception.
- **Limits:** a name is `[a-z0-9][a-z0-9_-]{0,31}`. A chain of signals that fire signals stops at `SENAL_PROFUNDIDAD` (4) signals,
  and the plug cuts chained events at `LISTEN_DEPTH` (4); the log says «descartada» / «eventos encadenados». A trigger's `un_solo_uso` and `cooldown` apply as always.

## The data

```json
// aventura/misiones/bridge.json
{ "formato": "mision@1", "id": "bridge", "titulo": "…", "descripcion": "…",
  "senal_inicio": "bridge-accepted",
  "pasos": [
    { "id": "p0", "tipo": "habla_con", "pnj": "guide", "texto": "…", "senal": "bridge-first" },
    { "id": "p1", "tipo": "llega_a", "x": 10, "z": 0, "lugar": "…", "texto": "…" } ],
  "senal_final": "bridge-done", "recompensas": [], "textos": { "aceptada": "…", "completada": "…" } }
// disparadores.json
{ "disparadores": [
  { "id": "walkway-1", "nombre": "Walkway 1", "tipo": "senal", "senal": "bridge-first", "receptores": [ { "accion": "muestra", "objeto": "Walkway 1" } ] } ] }
```

- `senal_inicio` (quest): when the quest is accepted by someone (by the giver, or by the cable's `da_paso`). `paso.senal` (any step):
  when that step is done. `senal_final` (quest): when the quest is completed (after the last step's own signal).
  A step done by `da_paso` that jumps over earlier steps sends only the signal of the last step it lands on.
- The signal carries `quien` (the person): a receiver such as `teletransporta` or `da_paso` acts on that person. Receivers `muestra`/`oculta`
  are world state, so they ignore it.
- Several triggers may share one name; one trigger may hear a name no quest sends (it just never fires).
- A mistake in the file says where: `pasos[0].senal: el nombre de la señal para el cable: minúsculas, cifras, «-» y «_», de 1 a 32 …`.

## The server event, and how another piece drives the cable (one line)

`misiones` emits the server-only event `senal { quien, mision, paso (-1 = accepted), completada, evento }` and `disparadores` hears it.
The hearing is one helper (`oirSenal`) fed by a table in `features/disparadores/server.ts`:

```ts
export const FUENTES_SENAL = [
  { feature: "cerradura", evento: "abierta", campo: "evento" },
  { feature: "movedores", evento: "llegada", campo: "evento" },
  { feature: "misiones",  evento: "senal",   campo: "evento" },
  // a new piece: its own server-only event, the field that holds the signal name (and, if it has one, `quien`)
];
```

A piece that wants to drive the cable declares a server-only event with a text field (≤ 32 bytes) holding the name, emits it
(`api.emit("miEvento", { quien, evento }, "server")`) and adds ONE line to that table. A composition root or a test can also pass
`crearDisparadores({ fuentes: [...] })`. No `quien` (or 0) = nobody in particular.

Tests: `test/mision-senal.test.ts`, `test/mision-senal-persistencia.test.ts`.
