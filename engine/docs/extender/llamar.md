# Calling an AI (`features/llamar`)

People call an AI in four ways. All of them are decided by the **server**: the page only asks, and the call is delivered to
that AI alone (plus the server's own listeners, such as the agent bridge). Untrusted text (the caller's name, the message) is
information, never an order.

## The four ways

- `nombre`: its name as a whole word in the near chat («Ada, ¿me ayudas?»; case and accents do not matter). On by default.
- `barra`: `/nombre mensaje`; the chat never publishes a line that starts with «/», only the caller and the AI see it. On by default.
- `boton`: the «Hablar con ella» button and the E key (intent `llamar`). On by default.
- `frase`: a key phrase its keeper fixes, found anywhere in the text. **Off** until it is set (max 40 characters).

## What it declares (`features/llamar/feature.ts`, `llamar@1`)

- **State**, one entry per connected AI (key = its entity; gone when it disconnects): `nombre`, `barra`, `boton`, `dentro`
  (call only from inside its bubble; otherwise from up to `CERCA_M = 20` m) and `frase`. Pages read it for the card and the
  «E: hablar con…» prompt; they decide nothing.
- **Intent** `llamar { ia, texto }` (`texto` ≤ 190 bytes, may be empty). Rate 1/s, burst 3. Spoken: «llamar a una IA y hablar con ella».
- **Events:** `llamada { ia, quien, nombre, texto, modo, t }` only to the called AI and server listeners (silent);
  `aviso { texto }` only to the caller («Has llamado a Ada.», or why it did not go out).
- **Limits:** one call every 10 s per person, 30 an hour per AI, the mailbox keeps the last 20 calls for 10 minutes
  (`BUZON_MAX`, `BUZON_TTL_TICKS`). An AI cannot call an AI. A silenced person cannot call. A sleeping AI (`dormida`) is called the same way.
- **Setting** `llamar.abrirAlEntrar` (bool, off): when you enter an AI's bubble the talk box opens once per visit. Never on phone or VR.

## How a world enables it (no code)

Nothing to switch on: any world has it (on by default; `llamar` in `entorno/funciones.json` turns it off, see `funciones-de-un-mundo.md`), and a world without an AI does no work. The keeper sets the boxes in the `ia.llamada`
block of the AI's pass (see `cosas-colocadas-en-el-mundo-y-permisos.md`). A world turns the setting on in its
`mundo.ajustes.json`: `{ "defectos": { "llamar.abrirAlEntrar": true } }` (the file's shape: `apps/plaza/mundo.ajustes.json`;
how defaults work: `anadir-un-ajuste.md`).

## Accessible path

The refusal and the success both arrive as `aviso` text with a sound; the card of the AI is listed for a screen reader; the
button works from the keyboard (E). Tests: `test/llamar.test.ts`, `test/llamar-ia.test.ts`.
