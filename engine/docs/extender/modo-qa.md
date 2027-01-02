# QA mode: one switch (QA1)

QA mode is the same telemetry pipe with more detail, asked for on purpose and marked. This is slice 1: the switch and the
mark. Marks with a picture (Q2), the full console (Q3), lenses by interval (Q4), the MCP tool (Q5) and a remote pass (Q6) come later.
Nothing here changes the simulation, the wire format or the fingerprint; with QA off, every report is byte-identical to before.

## Who decides: the server

| How | Effect |
|---|---|
| `MOTOR_QA=1` (or `startServer({ qa: true })`) | `GET /status` says `qa: true`. Any other value, or nothing, says `qa: false`. |
| A report with a `qa` mark on a server that did not allow QA | The mark is dropped before it is written. |

A remote pass (the owner of a world lets testers in) is NOT here: until it exists, QA is for a server started in QA mode.

## What the page does (`packages/client/src/qa.ts`)

- The capability `qaPermitida` is `/status`'s `qa`; a late answer sets it late. No answer = no.
- Setting `qa.activa` («QA mode», group «QA», **on by default**): listed only when `qaPermitida` is true, and worth nothing without it. On = the
  QA card is shown and the tester's voice can be recorded; off = neither. An «off» kept by a version where it was off by default is forgotten
  once (kept settings go from `v: 1` to `v: 2`, `packages/client/src/ajustes.ts`); from then on an «off» stays off.
- `?qa=movimiento,graficos` switches it on for this load, with those lenses. Lenses: `movimiento`, `graficos`, `consumo`,
  `interfaz`, `accesibilidad`, `red`, `funcionamiento`. `?qa` alone, `?qa=todas` or `?qa=all` is every lens; `?qa=0|no|false|off` is nothing.
  The setting alone, with no `?qa=`, is every lens. An unknown word is ignored and said (console + `ignoradas`). If the server does not
  allow QA, `?qa=` is ignored and the console says so.
- The `entrada` and `pulso` reports of a QA session carry `qa: "movimiento,graficos"` (text, the lenses in the plan's order);
  read them in `sesiones-<day>.jsonl`, `GET /sesiones` and `npm run sesiones`.
- Agents: `window.__numinia.qa` = `{ permitida, activa, lentes, ignoradas, estado() }`.

## Adding a lens

A lens is a word in `LENTES_QA`. What each lens turns on (images, interval captures, the full console) is the job of the later
stories; they read `__numinia.qa.lentes` and ask `lentes.includes("graficos")`. Tests: `test/qa-modo.test.ts`.

## The QA checklist inside the world (QA2)

**QA mode measures; it brings no content.** `MOTOR_QA=1` (or `startServer({ qa: true })`) switches on the mark, the verdict lines and
the server's own detectors, and adds no adventure and nobody to any world, empty or not. The same is true of the CLI checker.

The engine's checklist, «QA tests» (twenty-six judges, one adventure step per test), is **optional data**. A world that wants it writes it
once, offline, into its own adventure folder as ordinary `mision@1` and `pnj@1` files:

```
node packages/cli/src/qa-catalog.ts <adventure folder> [--lang en|es] [--center x,z]
```

`--lang` defaults to the world's `ficha.json` `idioma`; `--center` is where people appear (default 0,0), and a `qa-puestos.json` in the
folder places judges by id. A file that is already there is never overwritten; to refresh a generated file, move it away and run again.
No server calls this. The tester does a test in the world, then talks to the judge, who asks «How did it go?»: **Passes / Partly /
Fails** (or **Skip it**), reachable without a gesture like every adventure.

**Migrating a world that relied on QA mode adding the judges:** run the command on its adventure folder (with the server stopped, then
start it) and carry the files with the world. Use the same `--center` as the world's `aparicion`. The ids are unchanged, so progress
already saved under them still applies. A world whose folder already holds these files needs nothing.

**A world's own tests** need no generator: any dialogue option with `qa: { prueba, veredicto }` declares test `prueba`, and the adventure
that option advances (`accion` `avanzar_paso`) is a test adventure: its step ids are test keys, the words before the colon of a step's
text are its short name. The server reads the list from the world's files when it starts.

| Piece | Where |
|---|---|
| The engine's checklist: key, one-sentence task, question (English + Spanish), the judges' words | `packages/server/src/qa-pruebas.json` (data: add a test = add an entry). Keys are stable: the workshop's QA tab and the session logs use them |
| Turns that data into files (offline) | `packages/cli/src/qa-catalog.ts` (`writeQaCatalog`) with `packages/server/src/qa-aventura.ts` (`aventuraQA`). The judges talk within 3 m (`RADIO_JUEZ_M`) |
| Reads which tests a world declares | `packages/server/src/qa-lista.ts` (`listaDePruebas`) |
| An answer says which verdict it is: pnj@1 option `qa: { prueba, veredicto }`, `veredicto` one of `pasa`, `en_parte`, `no_pasa` (the format refuses any other and says so). The server tells only the page that chose it (event `prueba`, silent) | `features/misiones/` (`formato.ts` `VEREDICTOS_QA`, `server.ts`, `client.ts` `alPrueba`; pnj v8) |
| The page reports it: `{ k: "prueba", clave, veredicto, qa }` | `apps/plaza/main.ts` |
| The session log writes it as a line of `sesiones-<day>.jsonl` — **only with the `qa` mark**, which the server drops unless it runs in QA mode; a known verdict, a plain key, its own budget (200 per session) | `packages/server/src/sesiones.ts` (`SHAPES.prueba`) |

The line: `{"t":"…","sesion":"…","k":"prueba","clave":"escaleras","veredicto":"en_parte","qa":"movimiento,graficos,…"}`. Answering the same test again
writes a new line; **the latest line of a key is the verdict**. Skipping writes nothing. Nothing personal is added (no name, no address).
A QA tool outside the engine only reads these lines and shows them; it holds no QA logic.

Tests: `test/qa-sin-contenido.test.ts` (QA mode on an empty world and on a world with its own files), `test/qa-aventura.test.ts`.

**Where people appear stays clear.** In the QA Range nobody (guides, judges, the resident AI) stands within 12 m of the arrival circle. A resident AI has its own
place, «URSA CORNER» (-20, -27): a sign, a point of the map, a line on the arrival signs. Its walk stays within 6 m of that point; check a resident's file with
`HABITANTE=<file> node --test test/rincon-residente-qa.test.ts`.

## The checklist ticks itself (MIS1)

The server sees most of what the checklist asks for, so it marks those steps by itself, apart from the tester's verdict. Code:
`packages/server/src/qa-auto.ts`; its detectors are the server's own (`AUTO_DETECTORES` + `AUTO_ADICIONALES`). Only a server in QA mode has it.
They measure in **any** world, with or without test adventures: the mark is stored and logged. The names told to the tester, the accepted
verdict keys and «adventure complete» come from the tests the world declares (none declared: a mark is told by its key, `mision` is `null`,
and nothing is completed).

| Step | What the server saw (never the page's word) |
|---|---|
| andar | 8 m walked in one go (not a run, a dash or a jump) |
| correr | the run held for 4 s |
| salto · doble-salto | the avatar left the ground upward · pushed up again in the air |
| impulso | the dash feature's event `impulso.impulsa` (a different dash keeps the step as long as it emits it) |
| teletransporte · chat | `teletransporte.llega` · `chat.dicho` |
| teletransporte-aspecto | `teletransporte.llega` (the look itself is the page's; the server sees the trip) |
| efectos-golpe | `lucha.golpe` · `lucha.habilidad` (the hitter is `de`) |
| explosion-ver | `explosion.explota`: everyone within the 40 m it is told to |
| trampolin-saltar | `trampolin.lanza` (the launched person is `quien`) |
| aspecto-cambiar | `aspecto.viste` (who put a look on is `quien`; a wardrobe, a dressing zone or an order all count) |
| musica-altavoz | the music feature's shared state: a speaker that plays and the person within its radius (checked every 10 ticks; an ambient speaker counts for everyone) |
| editar-anclado | `objetos.hizo` (server-only) for a turn or a scale on a thing whose shared state says `fijado`: a pinned thing keeps its place but still turns and scales |
| avatar | the avatar feature's shared state for that person changed after they joined |
| capsulas-lanzar | the capsulas event `desplegada` (the capsule's id is `cap-<owner entity>`: the thrower is marked) |
| capsulas-usar | the pesca event `lanzado` on a site whose id starts with `cap-` (a cast at a capsule's pond) |
| capsulas-recoger | the capsulas event `plegada` with `motivo` = recoger (its owner folded it by hand; leaving or the switch going off does not count) |
| anim-derribado | the derribado event `cae` (the person the server felled) |

`capsulas-no` (the refusals) has no detector: the capsulas event `rechazado` is told to the person alone and does not carry who. These four keys live in `AUTO_ADICIONALES` (`qa-auto.ts`) until their `auto: true` flag is in `qa-pruebas.json`; then they can leave that list.

Stairs, ramps, blocks, parkour, map, book, meter, materials, sounds, loading and performance have no detector: only the verdict ticks them.

- **Both are kept.** An automatic mark says «this was seen done», never «it works»; the verdict (`pasa`, `en_parte`, `no_pasa`) is the tester's and is
  stored beside it. Neither writes the other; the latest verdict wins. A step is done for the adventure when it has either.
- **Complete.** When every step of an adventure is done the adventure is complete: the quest book's `hechas` gets it (misiones' `puertaQA` seam)
  and the tester hears «Adventure complete: …» (event `qa-auto.completa`, importance 2). Each seen step is also told once, «Seen: …» (`qa-auto.hecho`).
- **Stored shape** (per person, store key `qa:<guest id>` of the `qa-auto` feature, so another device of the same person sees it):
  `{ "pasos": { "<clave>": { "auto": Marca, "veredicto": Marca & { "v": "pasa"|"en_parte"|"no_pasa" } } }, "hechas": ["<adventure id>"] }`,
  `Marca = { "t": ISO instant, "via": "<feature.event>" | "movimiento.<x>" | "veredicto", "aparato": device name | null, "sesion": session id | null }`.
- **Session log** (`sesiones-<day>.jsonl`, written by the server, own budget of 120 lines per session): `{ t, sesion, k: "auto", ev: "paso", clave, mision, via, persona, aparato, clase? }`
  when a step is seen, and `{ …, ev: "aventura", mision, pasos, persona, aparato }` when an adventure is complete.
- AI inhabitants (`ia-…`) are nobody's tester: nothing is marked for them.

Test: `test/qa-auto.test.ts`.


**A test written ahead of its piece (`llegaCon`).** An entry of `pruebas` may carry `"llegaCon": "<what it waits for>"` (free text). While it is there the test is
not on the list: no step, no dialogue entry, not in `CLAVES_QA` (it shows in `PENDIENTES_QA`). The change that lands the piece deletes that one field and the test
takes its place in the list's order, with nothing else rewritten (`aventuraDe(datos, …)` builds the adventure from any data of that shape; the test that proves it is
`test/consola-ia-aventura.test.ts`). Used by the AI console's voice tests, which are written before their stories land.
## Graboso clips: kept by the server (QA mode only)

In any world that runs in QA mode (`MOTOR_QA=1`) every clip the tester records **from inside the world** with
the Graboso is also kept by the server: it is part of QA mode, not a separate piece. Nothing records by itself: the tester presses «Grabar» (or its key) as always; the clip is sent
when it is put away (by hand or by the 30–60 s hard cap). Outside QA mode nothing changes: no request, no route, no file.

### What happens

1. The page (`apps/plaza/graboso.ts`, option `qa`) sees a new clip. If QA is permitted AND on (`__numinia.qa.activa`), it sends the clip
   (`packages/client/src/graboso-qa.ts`, `subirClipQA`) to `POST /qa/clip` with the guest ticket, and says aloud (the aria-live line)
   «Clip guardado en la sesión de QA.» or why it could not (the local Descargar / Ver / Quitar keep working either way).
2. The server (`packages/server/src/clips-qa.ts`) writes it under `<MOTOR_MUNDO>/sesiones/clips/clip-AAAA-MM-DD-HH-MM-SS-xxxx.webm`
   (UTC; `.mp4` when that is what the browser made) and adds one line of kind `clip` to `sesiones-<day>.jsonl`:
   `{ t, sesion, k: "clip", fichero, tipo, bytes, segundos, x, z, clase, aparato }`. The client decides nothing but the bytes:
   `segundos` is **what the page claimed** (clamped 0–120), `sesion` / `clase` / `aparato` come from the server's own record of that
   connection, `x`/`z` from the simulation. The file name is made by the server; no path, IP or name is ever written or answered.
3. A tool that closes a QA session (outside the engine) reads those lines and files (`sesiones/clips/`) and lists them as the
   session's videos.

### The route

`POST /qa/clip`, body = the clip bytes, `content-type: video/webm` or `video/mp4`, header `x-clip-segundos`, `Authorization: Bearer <guest ticket>`.

| Answer | When |
|---|---|
| 404 (the route does not exist, and `hay` does not list it) | the server was not started in QA mode |
| 405 | the server keeps no sessions folder |
| 401 | no valid guest ticket |
| 415 | not webm / mp4 |
| 413 | over `qa_clip_max_mb` (64 MB; the body is cut) |
| 422 | empty, or the first bytes are not a webm (EBML) / mp4 (`ftyp`) |
| 429 | another clip from the same network address is still arriving (a local socket is never capped) |
| 503 | `CLIPS_QA_A_LA_VEZ` (2) clips arriving at once |
| 507 | the world's clips together reach `qa_clips_total_mb` (2048 MB) |
| 201 | kept: `{ fichero, tipo, bytes, segundos }` |

Limits are published in `limits.json` + `docs/FICHA-TECNICA.md` (`qa_clip_max_mb`, `qa_clips_total_mb`, state `config`). Clips are not purged by
the server (session files are, after 14 days): whoever runs the QA collects them when the session ends.

### Notes

- Any world may use it: the Graboso is for everyone unless the world defines it as a relic (then only its carrier records, and so only
  its carrier's clips arrive). `plantillas/qa-range` does not define it.
- A clip put away while the page closes (`pagehide`) is not sent: the page is gone. The next one is.
- Tests: `test/clips-qa.test.ts`.

## Tester's voice: recorded the whole session, kept in pieces (QA mode only)

In a QA session the tester talks aloud about what they see. The page records the microphone for as long as the session lasts, in
pieces of about 30 s, and the server keeps every piece in the world's folder so it can be transcribed later with the time of each
sentence. It is part of QA mode: a normal world never records anything, never asks for the microphone for this and has no route.

### What happens

1. The page (`apps/plaza/voz-qa.ts`; rules in `packages/client/src/voz-qa.ts`, no DOM, tested with fakes) waits for the tester's first
   click, key or touch (the browser wants a gesture) **with QA on** (`__numinia.qa.activa`). Then it asks for the microphone once and
   records with `MediaRecorder` (opus in webm when the browser can, else ogg, else mp4).
2. Every 30 s the recorder is stopped and started again, so each file plays alone; the finished piece goes to `POST /qa/voz` with the
   guest ticket and `x-voz-inicio` (epoch ms at which the page started it) and `x-voz-segundos`. A failed upload is tried once more
   3 s later; if it fails again the console says `[qa] voice piece not saved: …` and the recording goes on.
3. When the page is hidden (`visibilitychange`) the piece in progress is closed and sent at once and a new one starts; on `pagehide`
   what was recorded so far (the recorder hands out a chunk per second; at most the last second is lost) is sent at once, with `keepalive`
   when it is small enough, and the microphone is let go.
4. The head of the QA card (next section) says at all times whether it records, in one short line and with a dot: «Al tocar, se graba» before the
   first gesture, «Grabando para la QA» (red) while it records, «No se graba» otherwise, or what stops it («Micrófono bloqueado», «Sin
   micrófono») with the names of `apps/plaza/microfono-estado.ts`. Its button is «No grabar» before it starts, then «Pausar» (the piece in progress is kept and the microphone
   is let go) and «Grabar». A «no» is remembered in this browser until the tester presses «Grabar». A denied microphone is not asked for again
   by itself. A line is also said to screen readers when it starts, pauses or fails.
5. The server (`packages/server/src/voz-qa.ts`) writes `<MOTOR_MUNDO>/sesiones/voz/voz-AAAA-MM-DD-HH-MM-SS-mmm-xxxx.webm` — **UTC time at
   which the piece started**, milliseconds included — and one line of kind `voz` in `sesiones-<day>.jsonl`:
   `{ t, sesion, k: "voz", fichero, tipo, bytes, inicio, segundos, clase, aparato }` (`t` = when it arrived, `inicio` = the bounded start, ISO UTC).
   The start is a **claim**: it is believed only when it is not in the future and not more than 10 min before the arrival; otherwise
   the server uses the arrival minus the claimed seconds. Seconds are clamped 0–120. No IP, name or disk path is ever written or answered.

The Graboso asks for the microphone on its own: two `getUserMedia` calls are two streams, so neither one's stop silences the other
(the clip keeps its sound; the voice keeps recording). In XR the recording goes on (the pill is not in the lenses).

### The route

`POST /qa/voz`, body = one finished piece, `content-type: audio/webm`, `audio/ogg` or `audio/mp4`, headers `x-voz-inicio`, `x-voz-segundos`,
`Authorization: Bearer <guest ticket>`.

| Answer | When |
|---|---|
| 404 (the route does not exist, and `hay` does not list it) | the server was not started in QA mode |
| 405 | the server keeps no sessions folder |
| 401 | no valid guest ticket |
| 415 | not audio/webm, audio/ogg or audio/mp4 |
| 413 | over `qa_voz_trozo_max_mb` (8 MB; the body is cut) |
| 422 | empty, or the first bytes are not a webm (EBML) / ogg (`OggS`) / mp4 (`ftyp`) as the type says |
| 429 | another piece from the same network address is still arriving (a local socket is never capped) |
| 503 | `VOZ_QA_A_LA_VEZ` (4) pieces arriving at once |
| 507 | the world's voice together reaches `qa_voz_total_mb` (1024 MB) |
| 201 | kept: `{ fichero, tipo, bytes, inicio, segundos }` |

Limits are published in `limits.json` + `docs/FICHA-TECNICA.md` (`qa_voz_trozo_max_mb`, `qa_voz_total_mb`, state `config`). Pieces are not
purged by the server: whoever runs the QA collects them when the session ends. Tests: `test/voz-qa.test.ts`.

## The QA card: what to test, how it went, is it recording

On a server in QA mode the card is there as soon as the world is drawn. It shows one test at a time: «QA · 3 de 16», the adventure, the
test's name, what to do (a key written `[J]` in the world's text is drawn as a key) and what to look at. The tester answers **Bien / Regular /
Mal** (`pasa` / `en_parte` / `no_pasa`). «Bien» goes on; the other two are sent at once and open a note, written or said aloud. «Anterior» and
«Saltar» move without answering; «Terminar», or answering the last test, shows what was marked. A headset draws no page overlay: there the
voice keeps recording, the judges of the world take the answers and an agent ends the QA with the verb below.

- **The tests are the world's.** `GET /qa/pruebas` (`packages/server/src/qa-guion.ts`, `pruebasGuiadas` in `qa-lista.ts`) reads them from its
  adventures: bloque = the adventure's `titulo`; name = the step's `texto` before its colon; what to do = after it; what to look at = the step's
  `pista`. Only steps with a verdict (`qa.prueba`) are listed. An adventure comes after those in its `requisitos.misiones`. No tests: the card
  says so and still records and ends.
- **A verdict is the same `prueba` report** the judges cause, in the same line of `sesiones-<day>.jsonl`, with an optional `nota` at the end. The note
  goes in a second line of the same key: the latest line is the verdict. A test answered to a judge is ticked on the card and not sent twice.
- **Where it lives.** Under the compass, in the column the tracker then starts below. Folded, or while a window is open over that column,
  only its head stays, between the action bar and the bag. On a phone it starts folded. A reload keeps the test and the answers.
- **Code.** `apps/plaza/qa-guion.ts` (tests and answers, no DOM), `qa-tarjeta.ts` (drawing, with `piezas.ts`), `voz-qa.ts` (browser and wiring).
  Tests: `test/qa-guion.test.ts`, `test/voz-qa-aspecto.test.ts`.
- **Ending is a question first.** «Terminar» shows the summary and «¿Terminar la QA? Sí, terminar / No» (focus on «Sí» for who came by keyboard,
  Esc = No), closes the last piece of voice, then sends `POST /qa/terminar` with the guest ticket. It says «QA terminada» (and to a screen reader). If the world does not answer it says so and offers «Probar otra vez»; the voice is already closed.
- **Without a gesture.** Real buttons (Tab, Enter); the Keymap action `qa-terminar` (no key by default: pick one in Settings → Controls) asks, and
  confirms when pressed again; agents call `__numinia.qa.terminar()` (shows the question) or `terminar(true)` (ends it).
- **The server only marks it.** In QA mode `POST /qa/terminar` (`packages/server/src/qa-fin.ts`) replaces one small file,
  `<MOTOR_MUNDO>/sesiones/qa-fin.json` (`{ t, n }`: when, how many times it was asked) and writes one `k: "fin"` telemetry line. It closes nobody and
  deletes nothing: whoever runs the QA (the workshop's launcher, a script) reads the marker and ends the session its own way. 401 without a
  ticket, 404 outside QA mode; asking twice is harmless. Tests: `test/qa-fin.test.ts`.


### Answering in a headset
The judge's conversation panel in VR (`packages/render/src/vr.ts`, numbers in `dialogo-vr-geom.ts`) has a footer strip under the four answers with two separate lines: what confirms (trigger or A/X on the marked answer, which the line names; with none marked it says how to mark one) and what leaves (B, «leave without answering»). A/X with a conversation open and no answer marked shows a note and never jumps. Leaving gives no verdict; a verdict is only ever a press of the person on an answer.

### A previous tab is not another person
`Instance` lets go of an older tab of the same guest that reports itself hidden (heartbeat `oculta`) as soon as a newer tab of that guest is in front (`soltarOcultas` when the new one identifies, `soltarSiHayOtraVisible` when the old one goes to the background later), with `CIERRE_REEMPLAZO`. A visible older tab, another guest and AIs are untouched. Without it the headset's previous tab stood in the world as a still avatar until `SILENCIO_OCULTA_MS`. Test: `test/pestana-oculta.test.ts`; the QA step is `pestana-vieja-se-va`.

### The same tester in the next session
Every QA session is a new world folder. `node tools/qa-continuar.ts <sessions folder> <this session> [template] [language]`, run before the engine starts
(with a template it also gives birth to a folder nobody has made yet), copies from the latest earlier session ONLY what belongs to people: quest books and rewards, bag and action bar, goods, fishing basket, the tests seen or answered, the name chosen
with `/nombre` (or «Change name» on the sheet) and a house avatar. Roles, bans, places, what was built and the session logs stay behind, and so does an
uploaded body (its file lives in the old session). The guest is the same person because the launcher keeps one `MOTOR_SECRET` and the browser keeps its
ticket: another browser, or cleared site data, is another guest. It never overwrites a session already played, and it notes the order of the checklist in
`<world>/qa-continua.json`: when a build changes it, each list resumes at its first test not done (no note = that list starts again).
An adventure that is not `repetible` stays done in later sessions. Nothing leaves the machine; to forget everybody, delete the old sessions. Tests: `test/qa-continuar.test.ts`.
