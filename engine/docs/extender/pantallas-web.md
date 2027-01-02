# Web screens (N17): a panel of the world that shows a real web page

Detail moved out of `llms.txt`, which keeps one short pointer to this page. Nothing was changed in the text below.

## From llms.txt: Web screens (N17) (moved verbatim)

Web screens (N17): features/web — a panel of the world that shows a real web page. On PC and phone the page lays an iframe over the panel with CSS 3D transforms (packages/render/src/web.ts, three.js CSS3DRenderer loaded with the first screen; live only within 16 m, in front, no solid box in between); in VR there is no DOM in the headset's picture, so the panel is a preview card whose «Abrir fuera de VR» (ray + trigger) leaves VR and shows the link (apps/plaza/web.ts). The server asks each site once whether it may be framed (X-Frame-Options / CSP frame-ancestors → state `marco`: «si», «no», «?» or the source list; the page decides with `dejaEnmarcar` and its own origin); a refusing site (numinia.org today) is a card with «Abrir» everywhere. Safety: the world's allow-list `entorno/web.json` (numinia-engine/web@1: `dominios`, `pantallas`), https only (http only for loopback), never the engine's origin, iframe sandbox without top navigation, Permissions Policy with no camera/microphone/geolocation, no referrer. Intents `poner` / `quitar` (owners and the Game Director: action `dirigir`); chat /web, /web <url> [título], /web quitar <id>. Checked by test/web.test.ts and tools/e2e-piernas/web.mjs (serves its own pages: no network).

## Where the server may ask (AC3-M1)

The question «may this site be framed?» goes through `packages/server/src/pedir-fuera.ts`: public internet addresses only, checked on
the IP the socket dials, on every redirect too. A site on this machine or on a private network gets `marco` «?» (the page still tries
the iframe and keeps «Abrir»). For tests and QA, `MOTOR_PEDIR_LOOPBACK=1` lets the server ask 127.0.0.0/8 and ::1; private networks stay
closed. A new piece that asks for an address somebody else wrote uses the same door (`test/pedir-fuera.test.ts` holds the reviewed list).

## Video players and the Referer

An ordinary page is framed with `referrerpolicy="no-referrer"`. A video player is framed with
`strict-origin-when-cross-origin`: the service gets the world's origin, never the path. Without it YouTube answers
«Error 153». Players recognised (`reproductorDe`, features/web/feature.ts; the service's own player, no stream is
extracted or proxied): YouTube videos, shorts and live addresses; Twitch channels and recorded videos (needs
`parent=<host>`); Vimeo. A live address gets no start offset.

## A web content on a video screen

`poner` takes `en`: the id of a video object. The server accepts it only if that object exists and is a video, takes
its place, turn and size, keeps one content per screen (a new one replaces it), follows it when it moves and drops it
when it is deleted. The page draws it over the screen and stops the file's own picture and sound; while a live share is
on that screen the share is seen instead. In VR it is a card (no DOM in a headset's picture).

## The «Screen» panel

apps/plaza/pantalla-panel.ts (lazy). Opened from the Camera menu, from the prompt and the bar near a video screen, or
with a key of your own (Settings → Controls). It uses the nearest screen within 30 m: paste a link; share your screen;
play a file of yours without uploading; upload one (it lands on a new screen); take the content off; place a screen
where there is none (a one-second dark placeholder video, an ordinary video object). Sharing and playing from the panel
go to the video screen chosen in its list, never a nearer one, and stop if that screen disappears; with a web screen or
a new one chosen, a video screen has to be picked first (with no video screen near, only you see it, in a window). The
Camera menu's own «Share screen» still follows you to the nearest one. A site outside the list is added
only after an explicit «Allow» by whoever rules the world (`mandar`); whoever only directs is told the site is not listed.

## When the world lets everyone share
With `compartir: "todos"` (see `ficha-mundo.md`) a person without `dirigir` may `poner` with `en` only: a monitor within
30 m that is free or holds their own link, and `quitar` their own link. Not somebody else's screen, not the file's, no
free-standing screen, no change to the allow-list; 3 links at once, then 1 every 5 s. Who put each link is the server's
own identity of that person, kept in the feature's store (never read from a message) and erased with their data; a guest without a saved identity
loses the right with the session. Turning the setting back leaves the links that are there.
«Everyone» means people: an AI gains nothing from it, it needs `dirigir` as before.
