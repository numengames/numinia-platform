# AI voice on the page (VOZ1): hearing the AI inhabitant

An AI that joins as a player (MCP bridge, `packages/agent/`) says things with the chat verbs. Until VOZ1 a nearby person only **read** them; the headset
tester heard nothing. `features/voz-ia` adds the missing path: the page speaks the AI's near line with the browser's own speech synthesis.

## What a nearby person gets when an AI says something (base measured by reading the code)
| | desktop | phone | headset |
|---|---|---|---|
| chat line (`chat` event `dicho`, within 20 m) | yes: chat box (`apps/plaza/chat.ts`) | yes | yes: «Chat» view of the VR menu (`apps/plaza/xr-menu.ts`) |
| bubble over its head, 6 s | yes (`packages/render/src/nombres.ts`) | yes | yes, it is a plane in the scene |
| live-region notice (`announce`) | read by a screen reader | same | not visible in a headset |
| speech audio | only voice frames if the bridge has a voice engine (`--voz-cmd`, `docs/extender/voz-de-una-ia.md`); otherwise none | same | same |
| browser speech synthesis | only the «Spoken notices» setting, off by default, which reads **every** chat line | same | not used |

## What this piece adds
- **A switch of the world** (Features window «AI voice»), off by default: `entorno/voz-ia.json` = `{ "schema": "numinia-engine/voz-ia@1", "activa": true }`. Server: `features/voz-ia/server.ts`
  keeps one state entry `voz` while it is on (none while off: nothing is published, nothing runs); who may flip it: `features/interruptor.ts`.
- **What is spoken** (decided on the page, `features/voz-ia/oyente.ts:decidir`, run by `apps/plaza/voz-ia.ts`): only a **near** line (`chat` `dicho`) whose speaker the `ia` feature
  lists as an AI, within 20 m, not yours, tab visible. People's lines, zone lines and history are never spoken here (untrusted text from people stays out of this path).
- **Loudness**: the device voice cannot be panned (it is outside the audio graph), so distance is the volume: full within 4 m, down to 30 % at 20 m, times the «Notices» volume
  (`sonido.avisos`). The person can turn it off for themselves: setting `sonido.vozIA` («Hear the AI inhabitants», on by default, shown only where the device has speech).
- **Caption**: the bubble over the AI's head is kept up while it is spoken (at least 6 s, at most 16 s), and the chat line is there as before.
- **No voice on the device**: no `speechSynthesis`, no voices, or two utterances that end without starting → detected by capability, the person is told once («no voice… captions»; in the headset
  as a line in front of the eyes) and the captions stay. `__numinia.vozIA.estado()` says `capaz`, `motivo`, how many were said and why others were not.
- **Not twice**: if the AI's own bridge speaks with voice frames, the page hears them (`apps/plaza/voz.ts` `oidaHace`) and does not speak the line (it waits 450 ms for them: the written line goes first). With «Spoken notices» on, that setting already reads every chat line: this stays quiet.
- Queue and ducking: the engine's voice queue (`packages/client/src/voz-cola.ts`, a second instance); other audio steps back while it speaks; nothing runs (no timer) while idle or off.

## Not here
The AI's brain; people-to-people voice (`apps/plaza/voz.ts`); the language of the line (the page's language is used for the voice). Tests: `test/voz-ia.test.ts`; real browser, two pages and a real agent: `tools/e2e-piernas/voz-ia.mjs`.
