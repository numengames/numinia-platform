// The world scaffold lives in packages/cli/src/nuevo-mundo.ts (the installed engine carries it); this keeps its command.
//   node tools/nuevo-mundo.ts <new or empty folder> [--name=…] [--person=…] [--greeting=…] [--quest=…] [--place=…] [--thing=…]
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { main } from "../packages/cli/src/nuevo-mundo.ts";

export * from "../packages/cli/src/nuevo-mundo.ts";

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
