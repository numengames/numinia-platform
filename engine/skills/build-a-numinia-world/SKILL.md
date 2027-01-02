---
name: build-a-numinia-world
description: Use when asked to create or start a new Numinia world from an empty folder. Copy a template, check it, start the server, verify /status, then make it yours.
---

# Build a Numinia world

Run from the repository root (Node >= 24, `npm ci` done once), in bash. `WORLD` is a new or empty folder.

**1. Make the world** from the empty template (copies nothing if the folder has something in it):

```sh
export WORLD="${WORLD:-$HOME/my-world}" PORT="${PORT:-8790}"
mkdir -p "$WORLD" && test -z "$(ls -A "$WORLD")" && cp -R plantillas/blank-world/. "$WORLD"/
```

**2. Check it.** Exit 0 and `"issues":0` mean it is sound; fix every line it prints and run it again:

```sh
node packages/cli/src/check.ts "$WORLD"
```

**3. Start it.** It stays running (Ctrl+C stops it); wait for the `[instancia]` line:

```sh
MOTOR_MUNDO="$WORLD" PORT="$PORT" node packages/server/src/main.ts
```

**4. Ask it**, from a second terminal with the same `PORT`. The answer is JSON with the world's `nombre`:

```sh
curl -sS --fail http://127.0.0.1:$PORT/status
```

The start makes `$WORLD/claves.env` (the world's keys): never print, share or commit it.

**From a sentence** ("a lighthouse with a keeper and a quest"): `skills/build-a-numinia-world/from-a-sentence.md`.

**Make it yours:** edit `aventura/ficha.json` and `aventura/LEEME-IA.md` in the world, repeat step 2, restart.
Adventures: `docs/extender/aventuras-con-llm.md`. Entering as an AI player: `skills/enter-a-numinia-world/SKILL.md`.

**Spawn height warning** (`[aparicion]`, from step 2 or 3; a world whose floor is a model): the engine cannot know
which surface is the floor. In `entorno/entorno.json`, inside `aparicion`, set `y` to the height in metres of the floor
people walk on (0 if it is the ground), and `x`, `z`, `radio` so the whole square is over that floor. If you do not know
the height, ask whoever owns the model: do not guess. Check, restart, enter and see that you stand and walk on it.
