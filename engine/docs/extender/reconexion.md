# Reconnection (U1R): when the socket drops, the page comes back by itself

Not a game feature: it is how the page keeps its one connection to the world. Nothing to switch on; it is always there.

## What the person sees

- The socket closes without the person asking (a network change, a server restart, a phone that slept): the world notice
  (`#mundo-lleno`, `role="alert"`, so screen readers read it at once) says **«Connection lost. Reconnecting… (attempt n of 8)»**.
  The world stays drawn as it was; the avatar stops sending input until the world answers.
- The page waits `500 ms · 2ⁿ⁻¹` (cap 15 s), each pause jittered to between its half and its whole, then opens a new socket. Failed
  attempts in a row are counted; the count starts over when the server speaks. Eight failures is about a minute of trying.
- After the last one the notice becomes **«Could not reconnect to the world.»** with a **Retry** button (`#reconectar`, a real
  `<button>`, focused). Pressing it starts the cycle again at once. `online` and «the tab is visible again» also skip the rest of a pause.
- The person comes back as **the same guest** (the token the page keeps) and, with a world pass, as the same person (the pass is sent
  again). The world's state is read afresh: what was removed while they were away is removed on their page too.
- Never retried (the page says why and stops): the world's roles took the person out (close code 4003), the same person entered from
  another window (4008, see below), a world that was full at the very first try (4004), a server that could not be reached at all at
  the first try (the page has never joined, so there is nothing to «re-»connect).

## The pieces

| Where | What |
|---|---|
| `packages/client/src/reconexion.ts` | `Reconexion` (policy: which closes are final, `esperaDelIntento(n, azar)`, giving up) and `transporteReconectable(crear)`: a `Transport` for `ClientSession` that swaps the socket underneath. Time and randomness are injected. |
| `packages/net/src/index.ts` | `CIERRE_ROLES` (4003), `CIERRE_REEMPLAZO` (4008), `REANUDAR_PARAMETRO`, `conReanudar(url)`, `esReanudar(url)`. |
| `packages/client/src/index.ts` | `ClientSession.desconectar()` (stop sending), and a second WELCOME on a session that had joined makes it start over (others, unacked inputs, norms readers, mirrored shared state via `ClientRuntime.reiniciar()`). |
| `packages/instance/src/index.ts` | `connect(…, reanuda)`; once such a connection is identified, every OTHER connection of the same person (not an AI, not a link visit) is handed to the host's `reemplazar(entity)`. |
| `packages/server/src/server.ts` | `?reanudar=1` on the upgrade request → `reanuda`; `reemplazar` closes the old socket with 4008 (and terminates it after 1 s if the peer is dead). A late close of a replaced socket never lets go of an entity number somebody else holds now. |
| `apps/plaza/reconexion-ui.ts` | The notice, the Retry button, `__numinia.conexion()` → `{ estado, intento, maximo }`. |

## Why `?reanudar=1`

A page that lost its socket may reconnect before the server has noticed (the old socket's silence limit is 15 s): without a signal there
would be two avatars of the same guest for a while. A new connection that says it is *coming back* makes the server drop every older
connection of that guest at once. Two plain tabs of one browser (no flag) still coexist, as ever. Cost: when a server restarts and two
tabs of the same browser both come back, the second one to arrive replaces the first, which says «you entered from another window».
Nobody can use the flag to take over somebody else: the guest token it needs is the same one that already lets you join as them.

A full world (`aforo`) is checked before identity: a returning page that finds it full gets 4004 and keeps retrying with the pauses above
(its old avatar is released within the silence limit).

## Test and debug

- `test/reconexion.test.ts`: policy, transport (fake sockets, fake clock), the session starting over, the server letting go of the
  old avatar, and real sockets (cut socket, replacement, a server that goes away and comes back on the same port).
- `tools/e2e-piernas/reconexion.mjs`: own server (`E2E_RECONEXION_PORT`, else `E2E_SERVER_PORT` + 3, else 8925; the page comes from the battery's vite, or its own on `E2E_VITE_PORT`, default 5325); kills the server
  process with two people connected, checks the notice, the Retry button and the return as the same guests with exactly two people on
  the server.
- `?reintentos=<n>` in the page address: give up after n failed attempts instead of 8 (the e2e uses 2).

## Where the person comes back to

The server keeps, per guest, the last safe position it holds (`recuerdo`, never one sent by a client), and a person who returns with `?reanudar=1` is put back there instead of at the spawn area. The memory holds at most 1024 guests (`RECUERDO_MAX`, `packages/instance/src/index.ts`): past that, the oldest one is dropped, so a flood of new guests can make an old guest come back at the spawn area (the authorised one) instead of where they were. Nothing else is lost.

A server restart does not forget it: the same spot is also kept in the world's storage (`datos/sesion.jsonl`, travels in the world's zip; one line per guest id, Q16.16 numbers and the time it was kept). It is written when the connection ends, every `SITIO_CADA` ticks (10 s, staggered per person) while connected if the spot moved at least `SITIO_MIN_M` (1 m), and for everybody when the server is told to stop (SIGTERM/SIGINT: `Instance.guardarSitios`). A returning connection (`?reanudar=1`) within `SITIO_VALE_MS` (30 min) stands there again; a plain new tab, a return after the window, an entry that does not read (not whole numbers, a time from the future) or a spot with no free room get the authorised spawn area. A hard kill (SIGKILL, power loss) loses at most the last 10 s of walking and 1 m; what features keep (objects, Reserva, adventure book, roles) keeps its own, published window of 1 s (`limits.json` `feature_saved_loss_on_crash`). The file holds guest ids and spots: whoever downloads the world's zip gets them (they expire by themselves).

## A placement the transport repeats

`objetos` `colocar` carries an optional last field `op` (0…65535, default 0, additive: the wire of an older page is unchanged). The page and the AI's body number every `colocar` they send. The server remembers the last 16 numbers per person (with the content they came with, forgotten when the person leaves): the same number with the same content is a repeat, so it places nothing, spends no allowance and only answers `hecho` again with the first object's id. A number that comes with other content is a new placement. `op` 0 (an older page) is placed every time, as before. The number never authorises anything: the server decides each placement with its usual checks. The AI's bodies of one process draw their numbers from one shared counter, so any number of bodies never share one.
