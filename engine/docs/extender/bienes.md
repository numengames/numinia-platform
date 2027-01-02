# Digital goods (`features/bienes`)

A good is a thing that is yours. It comes out of a chest at the end of an adventure, the world signs a receipt of ownership
(Ed25519, no chain, no wallet) and the good waits in your inventory (key I). The receipt is a file you can take away; any
page, world or tool checks its signature with the key written inside. Full recipe: `bienes-digitales.md`.

## What it declares (`features/bienes/feature.ts`, `bienes@2`, level `base`)

- **State**: only what each person wears, `p:<entity>` with `ent`, `modelo` (sha256 of a `.glb`), `donde` (`mano` or
  `cabeza`) and `nombre`, so everyone near sees it. Owned goods are in the server's store, never in the shared state, and
  reach only their owner.
- **Intents**: `ver` (ask your inventory), `llevar { id, donde }` (wear a good that has a model; empty `id` = take it off) and
  `traer { parte, partes, t }` (bring a receipt from another world in up to `PIEZAS = 3` pieces of `PIEZA = 480` characters).
- **Events**: `inventario { n, emisor }` (then one `bien` per good, silent; `emisor` is the world's public key), `bien`
  (id, name, model, licence, quest, receipt in three fields `r1+r2+r3` of `TROZO = 512` bytes), `recibido { nombre }` (announced
  «Es tuyo: …» with the sound `magia`), `traido { ok, nombre, mundo, confia, dado, motivo }` and `aviso { texto }`.

## Switch and default

No switch: the piece is on in every world, but it does nothing until a quest gives an object. The only thing a world adds is
trust in other worlds' signers, and that list is empty by default.

## How a world enables it (no code)

Give an object as the reward of a quest, in the quest's JSON: `{ "tipo": "objeto", "id": …, "nombre": …, "descripcion": … }`
(optional `modelo`, `licencia`). Real example: the lantern in `aventuras/ejemplo/misiones/primeros-pasos.json`. To accept
receipts from another world, list its public key in `<aventura>/bienes/confianza.json` (`confianza@1`, read at each `traer`,
no restart). From a terminal: `npm run bienes -- <world folder>` lists and checks the goods; `POST /bienes/comprobar` checks
a receipt.

## Accessible path

The inventory is a panel of the player sheet (key I) and also an intent: `ver` is spoken as «ver mi inventario». `llevar` is
«llevar un objeto». A new good is announced as text, so a screen reader hears it without opening the panel.

## Limits

A receipt is ≈ 0.7-1.1 kB, at most 1,400 characters; it never travels page → server whole, only in pieces. A receipt from
another world is always checked but is yours here only if this world trusts its signer; one receipt belongs to one person.
Tests: `test/bienes.test.ts`.
