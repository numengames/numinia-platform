// The adventure checker lives in packages/cli/src/aventura.ts (the installed engine carries it); this keeps its command.
// Usage: node tools/aventura.ts [carpeta] | --esquemas
import { fileURLToPath } from "node:url";
import { comprobarAventura } from "../packages/cli/src/aventura.ts";
import { MODELOS_DE_CASA } from "./recursos-puente.ts";

comprobarAventura(process.argv.slice(2), { modelosDeCasa: MODELOS_DE_CASA, esquemas: fileURLToPath(new URL("../schemas", import.meta.url)) });
