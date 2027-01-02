# An outside AI finds and asks for any verb (`verbos` and `hacer`, A07-M5)

The bridge keeps its fixed tools and adds two generic ones over the world's own catalog. A new intent of any piece is reachable the day it is
declared: nothing to add here. Code: `packages/agent/src/verbos-mcp.ts` (the tools), `packages/agent/src/catalogo-ia.ts` (listing, checks and
the lists of care); test: `test/mcp-verbos.test.ts`.

- `verbos` {pieza?, texto?}: without arguments, the index; with a piece, each verb with its fields, limits and what they mean.
  A piece the world switched off (`funciones` state) is not listed: `verbos` names it and says how to switch it on.
- `hacer` {pieza, verbo, campos, confirmar?}: checks the fields, sends the intent and answers with what the world said.

**Who decides**: the server, always. The bridge adds no permission and takes none for granted; a refusal comes back with the server's reason
inside `<material>` (`RECHAZADO_POR_EL_MUNDO`). An AI never directs nor moderates (`PERMISOS_IA`, roles-mundo.ts), so the switches that ask
for «dirigir» (the dice among them) refuse every AI.

**Before sending**: a field that is unknown, missing or wrong is `CAMPO_MAL_PUESTO`, with the field and what it takes; an unknown piece or
verb is `VERBO_DESCONOCIDO`, with the ones that look like it.

**Care kept** (lists in `catalogo-ia.ts`; the test checks that every name in them exists):

| List | What it does |
|---|---|
| `PROPIAS` | the verb has its own tool (`colocar`, `mover`, `borrar`, `decir`…): `OTRA_HERRAMIENTA` |
| `RESERVADOS` | the bridge sends it itself, or it belongs to somebody else: `RESERVADO` |
| `SOLO_PERSONAS` | the verb is open, but one value of one field is for people only (`funciones.poner` with `normas`): `RESERVADO`; the server refuses it too |
| `CONFIRMA` | it cannot be taken back: `FALTA_CONFIRMAR` says what is lost, and only `confirmar: true` sends it |
| `COMPLETA` | it replaces a whole entry: what is not said keeps its present value |

**A new intent that destroys something goes in `CONFIRMA`**: nothing guesses it from its name.

**The yes is a person's, given to the server** (D-186, `packages/server/src/ia-confirma.ts`). `confirmar: true` only sends the request; it proves
nothing. The server holds every `CONFIRMA` intent of an AI, whatever client sent it, and answers with the piece's `rechazado` («it needs a person's
yes»). The connected people who could do it by hand get a private notice with a number and answer in the chat: `/confirmar <n>` or `/denegar <n>`
(text, so a keyboard, a phone and a screen reader reach it alike). On a yes the server runs the request it kept, and the piece checks the AI's
permission again. A request lasts 2 minutes and is lost on a restart or when the AI leaves; one per AI; after a no, that AI waits a minute. With
nobody there who may answer, it is not done. The world's owner lifts all this with `/ia-sin-confirmar sí` (factory: `no`; kept in the roles store,
so it travels with the world). People are not affected. The engine hook is `ServerApi.retener` (internal).

**No answer**: after 3 s without an event or a change, `SIN_CONFIRMAR`; it never says «done» without having seen it.

**Hosts that are not Node**: the bundle `puente-mundo.mjs` does not carry these tools (its upload budget is 240 kB). Plug them in with
`new PuenteMundo({ …, mas: herramientasVerbos })`, as `tools/mcp-mundo.ts` does.

## The body (`saltar`, `impulsarse`, `por_que_no_avanzo`, A08-M5)

Plugged in with `verbos`/`hacer` (code: `packages/agent/src/cuerpo-mcp.ts`; test: `test/cuerpo-ia.test.ts`), so the lean bundle does not carry
them. Jump and dash are the input a person's page sends (`Cuerpo.pulsa`): the server and the simulation apply the same rules and cooldowns.

- `saltar`: one press. `impulsarse` {grados?}: the 6 m dash; refused on cooldown, in the air or with no room.
- Take, drop and throw have no tool of their own: `usar {cosa}`, then `hacer {pieza: "cogibles", verbo: "soltar" | "lanzar", campos: {cosa, …}}`
  (`cosa` is the thing's key, without `cogibles/`; `lanzar` also takes `fuerza`, `dx`, `dy`, `dz`).
- `por_que_no_avanzo` {grados?}: `muro`, `cuesta`, `congelado`, `sentado` or `nada`, as text and data. It is `porQueNoAvanza`
  (`packages/sim/src/porque.ts`), a read of the owner's prediction that writes nothing. Frozen and seated reach it as two extra bits of the
  snapshot flags (32 and 64); an older server sends neither. Collision models (`colision: "malla"`) are not loaded by the bridge: then
  `seguro` is `false` when it answers `nada`.
