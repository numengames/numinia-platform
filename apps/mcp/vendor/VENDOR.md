# Vendored: the world bridge (`puente-mundo.mjs`)

`puente-mundo.mjs` is numinia-engine's world bridge (`PuenteMundo`, its
seventeen tools and the token way of asking numinia.com for a world pass),
bundled by the engine into one ES module with platform «neutral»: no
`node:` import and no import at all, so it runs inside the relay's Durable
Object `Cuerpo` (`src/cuerpo.ts`, story W8) in workerd. Its source language
is English and it carries no Spanish text table.

|                |                                                                                                             |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| upstream       | `numengames/numinia-engine`, `packages/agent/src/puente-neutral.ts`                                         |
| commit         | `ca9551663b5dd705599d748175386c87ce48f725` (engine 0.108.0)                                                 |
| built with     | `npm run puente` in the engine (`tools/empaquetar-puente.mjs` → `dist/puente-mundo.mjs`)                    |
| upstream bytes | 239971, sha256 `7b0678fc7832768d653a1a28e766fb0f23bcd594fed521a13db8de7616439717`                           |
| licence        | AGPL-3.0-only, © 2026 Numen Games S.L. — the engine's licence and the one `REUSE.toml` gives `apps/**` here |

The file is the upstream bytes with a six-line header in front (what it is,
the commit, the hash). `puente-mundo.json` is the engine's card of the same
build (version, hash, size, tool names), copied byte for byte.
`puente-mundo.d.mts` holds the types the relay uses, written by hand.
`test/puente-vendido.test.ts` fails if the header, this table, the card, the
bridge's bytes or the tools the relay lists disagree. It runs without the
engine's repository, so it cannot say the engine has moved on since.

## What the relay does not offer

Not listed and not run, at any setting (`NOT_OFFERED`, `src/cuerpo.ts`):

- `usar`: it operates the things of the world, which no AI could do through the
  relay before; no permission of the agent covers it yet.

Cut down by what the AI hears (`oye`, D-083), so that below `todo` nothing
others wrote reaches it that did not before:

- `oir` and `leeme_ia`: only at `todo`.
- `esperar` with `hasta: "mundo"`: only at `todo` (the world's lines are what
  `oir` hands out, and can carry what others nearby did or said).
- `mirar` lists no things of the world (their names and descriptions are free
  text) and `ir_a` offers no `{cosa}`. People's and objects' names are listed as
  before.

New to every AI with this bridge: `hablar` (no voice engine here, so it writes
like `decir`), `esperar`, `seguir` and `parar`.

Other things of the bridge the relay does not serve: its MCP resources and
prompts, its voice engine and ear and the card answers.

## Wire format

This bridge requires wire format 4 of the engine. In a world that runs an older
engine (format 3) the AI can still ask to enter, but every world tool answers
with an error that says the world runs an older engine and to use `salir`
(`OLD_WORLD`, `src/cuerpo.ts`), not with a silent wait.

## Refresh

1. In the engine, on the commit you want: `npm run puente`.
2. Copy `dist/puente-mundo.mjs` here behind the same six-line header, with
   the new commit, version, size and `sha256sum`, and `dist/puente-mundo.json`
   as it is.
3. Put the same commit, version and hash in this table.
4. Read the new tools and what they let an AI do; if the bridge's API
   changed, update `puente-mundo.d.mts`; then
   `npm test --workspace @numinia/mcp`.

## The house's library (`biblioteca.json`)

What an AI may place with `colocar`: the engine's own list of house models,
each by the sha256 the worlds serve it by. The bridge only sends a model's
hash, never a file; `src/biblioteca.ts` reads the id, name and hash, and the
schema of `colocar` lists the ids (story W9).

|          |                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------- |
| upstream | `numengames/numinia-engine`, `features/objetos/biblioteca.json`                                       |
| commit   | `ca9551663b5dd705599d748175386c87ce48f725` (the bridge's commit; the file last changed in `929107bf`) |
| bytes    | 6772, sha256 `ed5746c77b731260730ca194488952eb526980dc71fb7ab9f14629a3091a7672`                       |
| licence  | AGPL-3.0-only, © 2026 Numen Games S.L. (each model's own licence is in the file: CC0 or own work)     |

Copied byte for byte, with no header (it is JSON); `test/herramientas-cuerpo.test.ts`
checks its hash against this table. Refresh it with the bridge: copy the
engine's file on the same commit and put its size and `sha256sum` here and in
that test (`LIBRARY_SHA256`).
