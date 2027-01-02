// qa-rebuild: groups a COPY of the QA Range template into themed zones, in place, with every quest in the book on entry.
// Usage, from the repository root: cp -r plantillas/qa-range <folder> && node tools/qa-rebuild.mjs <folder> [--stored-signs|--save-signs]
// It never touches plantillas/ by itself. Signs are drawn by tools/qa-signs.py (python3 with Pillow);
// --stored-signs takes the committed drawings instead (Node only: what tools/build-deploy.mjs does), --save-signs renews them.
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { moveIntoZones, writeAdventures } from "./qa-zones.mjs";

const dir = process.argv[2];
if (!dir || !existsSync(join(dir, "aventura/pnj/guide-qa.json"))) throw new Error("give a fresh copy of the template before zones (it still has aventura/pnj/guide-qa.json)");
const signsFrom = process.argv.includes("--stored-signs") ? "stored" : process.argv.includes("--save-signs") ? "save" : "draw";
await writeAdventures(dir, moveIntoZones(dir, signsFrom));
writeFileSync(join(dir, "entorno/misiones.json"), JSON.stringify({ schema: "numinia-engine/misiones@1", todas_al_entrar: true, notas: "QA Range: every quest is in the book from the moment you come in. Choosing one with a person, or in the book, follows it." }, null, 2) + "\n");
