# Sleeping worlds on one machine

Run **one** gatekeeper and do not also supervise each world. The gate holds the fixed loopback ports; only an awake world needs a simulation process. It is not a public reverse proxy. World folders and the operator's registry are separate. No world is moved.

1. Run `npm ci` and `npm run build` in the engine checkout. Create one directory per world. Existing worlds keep their folders. A new empty directory is seeded on first entry.
2. Save an operator-owned JSON file **outside** the worlds. Example (the cap of one is for testing eviction, not a capacity claim):

```json
{
  "maximo": 1,
  "medidas": 9900,
  "archivo": "/srv/local/counters.json",
  "mundos": [
    {"id":"first","puerto":9901,"carpeta":"/srv/local/first"},
    {"id":"second","puerto":9902,"carpeta":"/srv/local/second","entorno":["/srv/local/settings/second.env"]}
  ]
}
```

3. Use absolute paths. `entorno` is optional: paths to trusted environment files for that child only, never inline keys. Keep the same world pass configuration and the same storage as the previous launcher. Do not copy keys into the registry, counters, logs or world archives. Check that the parent directory of `archivo` is writable. Use one writer. Never expose the counters port to other machines.
   A world may also run on **another engine version**: add `"motor": "/srv/local/engine-next"`, the absolute path of a built engine folder (with `node_modules` and `dist/plaza`). That world's process, working directory and page all come from there; every world without the field keeps the gate's own engine. Use it to move one world first and the rest later. The engine must have `packages/server/src/dormir.ts` (the child messages below). `--check` names what a folder lacks. Copy the world folder before its first start on a newer engine: a newer engine may write data an older one does not read.
4. Check `npm run portero -- /srv/local/registry.json --check`. This does not open ports, read environment file contents or start worlds. Stop the previous listeners **only after checking there are no visitors**. Start `npm run portero -- /srv/local/registry.json`. For a user service, run `node packages/server/src/portero.ts /srv/local/registry.json` directly with the engine as working directory and `Restart=on-failure`. Stop the gate gracefully before switching back to the old launcher.
5. Read the local panel on the `medidas` port (`/resumen` for JSON). Monitor wake-ups, busy periods, peak concurrency, recycling and refusals. Compare with memory pressure, private memory, tick and response p99 under representative concurrent visits before adjusting `maximo` or its override `MOTOR_MAX_MUNDOS`. There is no universal safe number.

## What counts

* `MOTOR_INACTIVO_MIN` defaults to 30. A direct input or a gesture reported on the heartbeat resets a visitor's clock. A neutral input, a heartbeat by itself, background traffic and an open microphone do not. In the last minute (at most half the timeout), only that visitor gets a warning with text, sound and a button. Acting cancels the warning. Close 4009 is final: reload to return. Autonomous residents and linked game connections are not judged as idle pages.
* `MOTOR_VACIO_MIN` defaults to 5 under the gate, off when the server runs alone. For either timer, 0 disables it and decimal minutes allow short tests. Empty time starts on launch or when the last visitor leaves; even a brief return resets it. A linked game or live remote source also keeps the world awake. AI residents alone do not. On expiry the server stops accepting connections, flushes saved changes and exits with code 0.
* Opening a world starts it. Status checks and the local world's card reader do not. At capacity, prefer the longest-empty world after allowing a new visitor time to enter. The child checks again before agreeing to stop. If all slots are in use the door says to retry later. There is no forced eviction of visitors.
* Child IPC: `ocupacion` reports the actual loopback `puerto` and `ocupados` when listening and on changes. `dormir` requests a fresh check: `ocupado` refuses, otherwise the child exits. Only process exit frees its slot. Loss of the parent channel shuts the child down.

## Verify

`node --test test/inactividad.test.ts test/dormir.test.ts test/occupancy.test.ts test/portero*.test.ts`. To verify actual sleep rather than just successful re-entry, compare the panel with `/status` on the same port before and after the last visitor leaves. The sleeping response has `dormido: true`. Re-enter and check a saved change. Never accelerate timers in a world other people are using.
