# World files: how a piece reads its own (`ServerPart.world`)

A world is a folder; a piece that takes data from its `entorno/` says so in its own `server.ts`. `features/mundo.ts`
(`conMundo`) only walks the list: a new file needs no edit there.

```ts
const inWorld: WorldPart = {
  files: ["things.json"],                    // every file of entorno/ it reads
  load: (w) => {
    const read = readThings(w.read("things.json"));
    for (const problem of read?.problems ?? []) w.log(`[mundo] things.json: ${problem}`);
    return read ? makeThings(read.value, w.io) : undefined;   // undefined = the house piece stays
  },
};
export const makeThings = (...) => serverPart(things, (api) => { ... }, inWorld);
```

What `load` receives (`WorldData`, `packages/feature/src/index.ts`):

- `read(file)`: the parsed file, `undefined` when the world has none; read once per start.
- `log(line)`: what the world's owner should know. Say what was left out and why.
- `io`: `{ leer, escribir? }`, for what the running piece reads or saves later.
- `language`: the world's language, when the caller gives one.
- `services`: what the server lends (`decir`, `pedir`).
- `shared(key, make)`: one instance per world for something several pieces use (`ganchosDelMundo`, `interaccionesDelMundo`).

Rules: each file in `files` has its line in `features/formatos.ts`; a wrong file never stops the start; a piece wrapped with
`conmutable` keeps its `world`. Keys of `entorno.json` that belong to the instance and not to a piece (where people appear,
pace, theme, void, flight) stay as readers in `features/mundo.ts`. Tests: `test/mundo-piezas.test.ts` checks that every piece
reads only what it declares and that the template worlds start as recorded (`node test/mundo-piezas.test.ts --record` to
record again after an intended change).
