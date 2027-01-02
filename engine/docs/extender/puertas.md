# Doors (`features/puertas`)

A door is a thing of the world that the **server** opens and closes. The page never decides anything: it asks (`usar`), the
server checks that you are within reach (`api.within`), flips the shared state and tells everyone near (`CERCA_M = 30` m).
The page only draws the slab turned 90° on its hinge (`hoja()` in `client.ts`, pure).

## What it declares (`features/puertas/feature.ts`, `puertas@1`, level `base`)

- **State**, one entry per door (key = its id, `[a-z0-9-]{1,16}`): `nombre`, `x`, `y`, `z` (hinge; `y` = floor height, m),
  `ry` (degrees, where it faces when closed), `ancho`, `alto` (m), `radio` (reach, m, 1-16), `abierta`, `cierraEn`
  (seconds until it closes by itself, 0-120, 0 = never) and `aviso` (`abrir` or `cerrar`, the word of the prompt).
  The card (`role: "puerta"`) carries `interact: { intent: "usar", prompt: "{aviso} {nombre}", hold: MANTENER_S }`.
- **Intent** `usar { puerta }`: open if closed, close if open. Rate 2/s, burst 4. Spoken form: «abrir o cerrar la puerta».
- **Events** `cambio { quien, puerta, nombre, abierta, texto, x, z }` (to those near; `quien = 0` when it closed by itself or a
  button opened it; announced with the sound `paso`) and `rechazado { motivo }` (too far, no such door).
- **Hold to use:** `MANTENER_S = 0.6`. E, the action button (phone) or the trigger (VR) must be held that long before the
  intent leaves the page; releasing early sends nothing.

## How a world enables it (no code)

Put the doors in the world folder, in `interacciones.json` (`numinia-engine/interacciones@1`, read by `features/interacciones.ts`),
under the list `puertas`. Without the file there is no door and the sim fingerprint is the same as without the piece
(measured in `test/interacciones.test.ts`). Each line that is badly formed is left out and the log says why.

```
{ "puertas": [{ "id": "norte", "nombre": "Puerta norte", "x": 6, "z": 0, "cierraEn": 10 }] }
```

Optional fields: `y`, `ry`, `ancho`, `alto`, `radio`, `cierraEn`, `abierta`. This is the same door the test uses
(`PUERTA` in `test/interacciones.test.ts`, `cierraEn: 1`). A button opens a door from afar: see `botones.md`.

## Accessible path

Same gesture on every device: «E: abrir Puerta norte» on a PC, the action button on a phone, ray and trigger in VR. For a
screen reader and for an agent the card lists the door and `features.use("puertas", "<id>")` does the same as the key. The
`cambio` event is announced as text («{texto}») with a sound.

## Limits

The slab is drawing, not collision: a wall does not stop whoever has not opened the door. A door has no owner or key.
Tests: `test/interacciones.test.ts`. Longer recipe for the three pieces: `puertas-botones-y-cosas-que-se-cogen.md`.
