# Buttons (`features/botones`)

A button is a thing of the world you press from close by. The **server** counts the press, lights the button for one
second (`LUZ_TICKS = 20` ticks at 20 Hz), tells those near (`CERCA_M = 30` m) and fires a server-only signal that other
pieces can hear. Today the one listener is `features/puertas`: a button whose `puerta` names a door opens it.

## What it declares (`features/botones/feature.ts`, `botones@1`, level `base`)

- **State**, one entry per button (key = id, `[a-z0-9-]{1,16}`): `nombre`, `x`, `y`, `z` (`y` = height, m), `radio` (reach,
  m, 1-16, default 2), `pulsado` (lit now), `pulsaciones` (how many times it was pressed) and `puerta` (the door it opens;
  empty = none). Card: `role: "boton"`, `interact: { intent: "pulsar", prompt: "pulsar {nombre}", hold: MANTENER_S }`.
- **Intent** `pulsar { boton }`. Rate 2/s, burst 4. Spoken form: «pulsar el botón». You must be within reach; the server checks.
- **Events:** `pulsado { quien, boton, nombre, n, texto }` (to those near, sound `campana`); `senal { quien, boton, nombre,
  puerta }` (scope `server`: only server parts hear it with `api.listen("botones", "senal", …)`, never a page; silent);
  `rechazado { motivo }` (too far, no such button).
- **Hold to use:** `MANTENER_S = 0.5` (hold E, the action button or the VR trigger; releasing early sends nothing).

## How a world enables it (no code)

`interacciones.json` of the world folder (`numinia-engine/interacciones@1`), list `botones`. No file, no buttons, and the
sim fingerprint does not change (`test/interacciones.test.ts`). A malformed line is dropped and the log says why.

```
{ "puertas": [{ "id": "norte", "nombre": "Puerta norte", "x": 6, "z": 0, "cierraEn": 10 }],
  "botones": [{ "id": "rojo", "nombre": "Botón rojo", "x": 12, "z": 0, "puerta": "norte" }] }
```

This is the door and button pair of the test (`PUERTA`, `BOTON`). Optional fields of a button: `y`, `radio`, `puerta`.
A button with a `puerta` that does not exist still counts the press and sends the signal; nothing opens.

## Accessible path

Same gesture everywhere: «E: pulsar Botón rojo» on a PC, the action button on a phone, ray and trigger in VR; an agent uses
`features.use("botones", "<id>")`. The press is announced as text and with a sound; the card lists the button.

## Limits

The only action today is opening a door; a second one is a few lines in another server part that listens to `senal`.
Tests: `test/interacciones.test.ts`. See also `puertas.md` and `puertas-botones-y-cosas-que-se-cogen.md`.
