// numinia-mundo (A10-M7): the entry of the one-file program an AI's owner runs from any folder, with no clone and no node_modules:
//   node numinia-mundo.mjs                  the MCP bridge over stdio (tools/mcp-mundo.ts, same options)
//   node numinia-mundo.mjs nuevo <id>       makes the AI's key where it runs (tools/agente.ts; also `billete`)
//   node numinia-mundo.mjs --herramientas   prints {motor, herramientas} and leaves
// Settings (MUNDO_URL, AGENTE_ID, AGENTE_CLAVE or AGENTE_TOKEN…) come from the environment or from `numinia-mundo.env` NEXT TO THIS FILE, so no secret
// has to be typed in a command. Only that folder is looked at, never the working directory: a file somebody else left there must not say where the
// token goes. The environment wins. Built by tools/empaquetar-puente.mjs, which also puts the Node version check before everything else.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AJUSTES } from "./recursos-puente.ts";

if (AJUSTES) {
  const fichero = fileURLToPath(new URL(AJUSTES, import.meta.url));
  if (existsSync(fichero)) try { process.loadEnvFile(fichero); } catch (e) {
    process.stderr.write(`[puente] no puedo leer ${AJUSTES} · cannot read it (${(e as NodeJS.ErrnoException).code ?? "error"})\n`); process.exit(2);
  }
}
if (["nuevo", "billete"].includes(process.argv[2] ?? "")) await import("./agente.ts");
else if (process.argv[2] === "--comprobar") { process.argv.splice(2, 1); await import("./aventura.ts"); } // run by `proponer` on a throwaway folder
else await import("./mcp-mundo.ts");
