// The scripted player lives in packages/cli/src/probar-aventura.ts (the installed engine carries it); this keeps its command.
//   node tools/probar-aventura.ts <template | world folder | adventure folder> | --plantillas [--json] [--tope=<s>] [--puerto=<n>]
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { principal } from "../packages/cli/src/probar-aventura.ts";

export * from "../packages/cli/src/probar-aventura.ts";

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) void principal();
