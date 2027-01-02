# Video screens (`features/video`)

**Card.**
- **What it is:** a screen object in the world into which a designer loads one video from a provider registry (`features/video/proveedores/`, one file each): `local` (a video file of the world), `youtube`, `twitch`, `enlace` (opens outside).
- **Turn it on:** `entorno/videos.json` (`numinia-engine/videos@1`): `{ "activa": true, "hosts": ["example.org"], "pantallas": [{ "id": "screen-1", "titulo": {"es":"…","en":"…"}, "proveedor": "local", "ref": "<sha256>.webm", "poster": "<sha256>.png", "x": 0, "y": 1.8, "z": -6, "ry": 0, "ancho": 3.2, "alto": 1.8, "alcance_m": 6, "senal": "watched-it" }] }`. No file = off (no screens, no cost). The Features switch «Pantallas de vídeo» flips `activa` and writes the file.
- **What the player sees:** a slab (or the poster) with its name. Near it: «E: ver …» (or click / tap / the big button). `local` plays on the screen itself (a WebGL texture, so also in VR). `youtube`/`twitch` show a panel with «Reproducir»; the player is created only after that press. `enlace` opens outside.
- **Accessible path:** intent `abrir {id}` (spoken «ver un vídeo») from E, a click, a button or an agent; Esc or «Cerrar» closes; the card (`role: pantalla`) is what agents read. Nothing autoplays.
- **Changing the video:** intent `poner {id, enlace}` (spoken «poner un vídeo en la pantalla»): the box «Paste the video's link» at the top of the opened screen. Only whoever directs, rules or may build here, and near the screen. `enlace-pegado.ts` turns the link into a provider and its reference (YouTube, a Twitch channel, a video of this world, or an https page of a site in `hosts`); it is written to `videos.json` and everybody gets it.
- **Limits:** one video at a time; closes on walking away (`alcance_m` + 2 m); tier C/D and VR show the poster + «open outside» for youtube/twitch; at most 32 screens; `alcance_m` 1–30; `ref` ≤ 300 bytes. Local files ride in the world's uploads (`datos/activos/<sha256>.mp4|webm`, served with byte ranges, same origin): 32 MB per file through the upload door, 64 MB per file in the world zip. No ffmpeg: a local video without poster gets a frame at ~5 s taken on the client.

## How it works
- The server owns the screens and builds the address (`validarRef` → `urlReproductor`/`urlPagina`); the page never invents one. `abrir` checks distance and `rate`, and answers `abierto { url, pagina, modo, padre }` to that person only.
- `twitch` needs the embedding page's host (`parent`): the page appends it with `conPadre`; a host that is not a plain hostname loads nothing. `enlace` only accepts https hosts listed in `videos.json` `hosts`.
- Privacy: pressing «Reproducir» connects with the provider (the panel says so). `youtube` uses the privacy-enhanced host. Review the provider paper before production (`vendor-gdpr-due-diligence`). The page's CSP is not changed here: today the world page sets none that blocks frames; if one is added it needs `frame-src https://www.youtube-nocookie.com https://player.twitch.tv`.
- Signal cable: a screen with `senal` emits the server-only event `video.senal { quien, pantalla, evento }` on `abrir`; `FUENTES_SENAL` in `features/disparadores/server.ts` has the line, so `tipo: senal` triggers of that name fire.
- Adding a provider: one file in `proveedores/` + one line in `proveedores/index.ts`.
- Tests: `test/video.test.ts`.
