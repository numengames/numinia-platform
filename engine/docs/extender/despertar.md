# Waking a point with a QR (`features/despertar`)

A real QR code opens a signed URL; the server turns it into one event that **everyone** sees as a column of light and a line of
text over a point of the plaza for a few seconds. Nobody on the page can ask for it: the piece has **no intents**.

## What it declares (`features/despertar/feature.ts`, `despertar@1`, level `frontera`)

- **Event** `despertado { punto, texto, x, z, ms }` to everyone (`announce` at `[x, z]`, sound `magia`, importance 2, so a screen
  reader hears the text with its place). `ms` is 500-60000, how long the effect lasts.
- **Store** (survives restarts): per point, the last time it woke (UTC) and how many times; no person is recorded.
- **Setting** `despertar.columna` (bool, default on): a person can turn the column of light off; the text notice arrives anyway.
- **Route** `GET /e/<token>` (`server.ts`): a valid token wakes its point; a forged token answers 404 and does nothing; a point
  already awake ignores a second scan until `ms` has passed («Ya está despierto»).

## How a world enables it

Points live in `features/despertar/enlaces.json` (`numinia-engine/enlaces@1`), validated by `leerPuntos` in `tokens.ts`
(`id` 1-32 of `a-z 0-9 _ -`, `nombre`, `x`, `z`, `texto` ≤ 96 bytes, `ms`). The real file today:

```
{ "id": "fuente", "nombre": "la fuente", "x": 0, "z": 12, "texto": "¡La fuente despierta!", "ms": 10000 }
```

The token is `<id>.<24 hex>`, signed with the server secret `MOTOR_SECRET` (16+ characters, see `variables-de-entorno.md`).
Without a secret no QR is valid and the log says so. To print what each QR must open:

```
MOTOR_SECRET=<the server's> npm run enlaces -- https://my-site
MOTOR_SECRET=<the server's> npm run enlaces -- qr https://my-site qr
```

The first prints `id`, name and URL per point; the second writes one SVG per point in the folder `qr`.

## Accessible path

The notice is text plus sound with a position, not only light. Switching the column off in the settings keeps the notice.
Page that opens from the QR is plain HTML that says which point woke.

## Limits

One list for the whole server (not per world folder). Points are fixed in the file; adding one means editing it and
re-printing the QR. Tests: `test/despertar.test.ts`, `test/enlaces.test.ts`, `test/enlaces-clic.test.ts`.
