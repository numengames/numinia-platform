# Shared screens: a screen capture or a local video file on a world's video screen (M18)

Somebody near a video screen shows it their screen, or a video file of their own computer. Nothing is uploaded or stored:
the page encodes picture and sound and the server relays them, unopened, to whoever is near the screen.

## Where it lives
| Part | File |
|---|---|
| Share button, floating window, file player; `compartirPantalla()`, `compartirFichero(file)`, `parar()`, `estado` | `apps/plaza/pantalla.ts` |
| Encode, send, receive, decode (WebCodecs: VP8 or H.264, Opus) | `apps/plaza/pantalla-red.ts` |
| What keeps a hidden tab sending (worker clock, sound capture) | `apps/plaza/pantalla-red-captura.ts` |
| Pure decisions (size, bars, bitrates, jitter buffer) | `apps/plaza/pantalla-red-logica.ts` |
| Wire: message 17, operations 1–6 picture, 7 sound up, 8 sound down | `packages/net/src/pantalla.ts` |
| Rules: who may share, who receives, bandwidth guards | `packages/instance/src/pantallas.ts` |
| The picture on the screen (whole, black bars) and its sound | `packages/render/src/medios.ts` (`enVivo(stream, oir)`) |

## Rules
- One share per screen and per person; limits in `limits.json` (`pantalla_*`).
- Sound follows the picture's rules exactly: same viewers, same bubbles and blocks. It is heard from the screen, falls with
  distance, and obeys the screen's volume and mute. The file of the screen is silent while a share is live.
  Who is inside the bubble is the person (in XR, the head), not the camera behind them. A screen with `volumen: 0` is mute for
  shares too: to hear them, the world must give that screen a volume.
- A screen capture is never played on the sharer's own page. A shared file is, from the screen.
- Sound needs the browser to give it: in the picker, share a browser tab (or the system, where offered) and tick its audio.
- Without `AudioEncoder`/`AudioDecoder` there is picture only; without WebCodecs video nothing is sent or received.
- The size sent follows the picture that really arrives, not what the track says when the share starts (that answer is provisional). A new
  size that holds for 0.4 s is taken from a key frame on, in the same share; until then it is fitted with bars. `ESTADO` keeps the first
  size: a viewer who arrives later takes the real one from the first picture. An encoder that cannot take the new size keeps the old one.

## Accessible path
The share button and `P` key; the sentences said when a share starts, stops, has no sound or cannot be done.

## Who may share
The world's setting `compartir` in `aventura/ficha.json` (see `ficha-mundo.md`): `moderadores` (default; an absent field
means this) = whoever has `dirigir` or `mandar`; `todos` = anyone in the world. The server checks it on every start and,
when it closes, ends the live shares of people who no longer may, with the reason. Visits by link and people behind the
gate never share. Moderators can always stop somebody else's share (a button in the «Screen» panel while one is playing there). A person who may not share still gets the private
floating window that only they see.
