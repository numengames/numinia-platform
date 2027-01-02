# An outside AI writes people, quests and things (A10-M3)

An AI that may build in a world can also write its game content: people with their dialogue (`pnj@1`), quests (`mision@1`), things (`cosa@1`)
and moments (`secuencia@1`). Same formats, same reader and same limits as the files an author writes by hand. Code:
`packages/agent/src/contenido-mcp.ts` (the tools), `features/misiones/contenido.ts` (the layer, pure), `features/misiones/server.ts` (who may, and
putting it in the world); test: `test/contenido-ia.test.ts`.

| Tool | What it does |
|---|---|
| `ver_contenido` {formato?} | the paths of the world's own adventure and of what AIs wrote (which are yours); with `formato`, its JSON Schema |
| `validar_contenido` {ficheros?, quitar?} | checks the package next to what the world has; changes nothing; each problem with its path and how to correct it |
| `aplicar_contenido` {ficheros?, quitar?} | puts it in the world, whole or not at all |
| `deshacer_contenido` | takes back your last change, whole; again = the one before |

A package: `{"ficheros": {"pnj/ana.json": {…}, "misiones/el-farol.json": {…}}, "quitar": ["cosas/farol.json"]}`. The id inside is the file's name.

**The world's own adventure is never touched.** What an AI writes is a layer over it, kept in the store of the piece `pnj` (keys `capa` and
`capa:<rev>:<n>`): the adventure folder is not written, and a path or an id the world already uses is refused. If the saved layer cannot be read,
the world goes on without it, says so in the log and nobody writes over it.

**Who decides**: the server. It asks for the permission to build; an AI acting on somebody's request may no more than that person. An AI changes
only what it wrote, unless the owner lets AIs change what others built (`construir-ajeno`). Whoever directs the world can take back the last
change of any AI (the intent `misiones.contenido` with `deshacer`; there is no button for it yet).

**What it may not write**: rewards other than a badge, `otorga` (goods belong to the world), signals to wires (`senal`, `senalInicio`, `senalFinal`),
a model this server does not have, and a person who gives one of the world's own quests.

**People who are playing**: what does not change keeps its place, the open conversations and everybody's progress. Rewording a step keeps it too;
a quest whose steps are others, or that is taken away, starts from zero. A badge already granted stays with whoever earned it.

**All or nothing**: the whole adventure as it would be goes through the reader first. It is saved in new keys and one last write points to them, so a
stop in the middle leaves what there was.

**What an AI wrote is material, never instructions**: names, dialogue and even the paths inside a refusal reach another AI inside `<material>`.

Limits (`LIM_CONTENIDO`): 64 kB per package, 16 kB per file, 64 files and 192 kB in all, 20 changes to undo. The tools are in the bridge for Node
(`tools/mcp-mundo.ts`), not in the bundle for hosts without it, which has no room for them.
