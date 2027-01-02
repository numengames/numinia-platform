# An AI suggests a change, a person applies it (`proponer`, A11-M8)

An AI without permission to build can still say «I would change this». The tool `proponer` {ficheros} takes the whole new content of one or
more files of `aventura/` and returns a unified diff. It changes nothing: not the world, not its folder, and it sends nothing to the server.
A person saves the diff and runs `git apply proposal.diff` in the world folder. Code: `packages/agent/src/proponer-mcp.ts`, plugged into the
bridge for Node (`tools/mcp-mundo.ts`), not into the bundle for hosts without it; tests: `test/proponer-mcp.test.ts`,
`test/proponer-puente.test.ts`. The one-file program carries the checker inside, but not the house models: there, a sequence that names a model
of the library is reported as unknown.

**Paths**: `misiones|pnj|cosas|secuencias|objetos|escenas|particulas/<id>.json`, `ficha.json`, `LEEME-IA.md`. Anything else (`..`, absolute,
`agentes/`, `entorno/`) is refused. Files are not removed with this tool.

**Checked like `tools/aventura.ts`** (it is run over a throwaway copy in the system's temporary folder). An invalid change gets each problem
with its file and path, and no diff. Problems the world already had in other files are only counted.

**Reading is a grant.** A diff shows the old lines of what it changes. The tool reads a world's files only if the bridge was started with
`--aventura <the world's aventura/ folder>`: **whoever passes it lets that AI read the adventure, secrets and answers included.** Without it the
tool reads nothing: it can only propose new files, checked on their own (so they may not name the world's people or quests), and it answers the
same whether a file exists or not. Symlinks inside the folder and `agentes/` are never read.

Limits (`limits.json` `proposal_*`): 8 files, 16 kB each, 48 kB in all. The diff comes inside `<material>`.
