// Offline and optional: writes the engine's QA checklist (packages/server/src/qa-pruebas.json) into a world's adventure folder
// as ordinary mision@1 and pnj@1 files. No server calls it: a QA server (MOTOR_QA=1) only measures and keeps reports, and a
// world has the tests its own files declare. A file that is already there is never overwritten.
//   node packages/cli/src/qa-catalog.ts <adventure folder> [--lang en|es] [--center x,z]
// --lang: the words (default: the world's ficha.json `idioma`). --center: where people appear (default 0,0); a judge named in
// the folder's qa-puestos.json stands there instead. Docs: docs/extender/modo-qa.md.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { idiomaDelMundo } from "../../server/src/idiomas.ts";
import { aventuraQA, leerPuestosQA } from "../../server/src/qa-aventura.ts";

export function writeQaCatalog(dir: string, o: { lang?: string; center?: { x: number; z: number }; log?: (l: string) => void } = {}): { written: string[]; kept: string[] } {
  const made = aventuraQA(o.lang ?? idiomaDelMundo(dir), o.center, leerPuestosQA(dir, o.log));
  const written: string[] = [], kept: string[] = [];
  for (const f of [...made.misiones, ...made.pnj]) {
    const to = join(dir, f.fichero);
    if (existsSync(to)) { kept.push(f.fichero); continue; }
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, JSON.stringify(JSON.parse(f.texto), null, 2) + "\n", { flag: "wx" });
    written.push(f.fichero);
  }
  return { written, kept };
}

if (import.meta.main) {
  const args = process.argv.slice(2), valor = (n: string) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
  const dir = args[0], lang = valor("--lang"), c = valor("--center")?.split(",").map(Number);
  if (!dir || dir.startsWith("--") || !existsSync(dir) || (args.includes("--lang") && lang !== "en" && lang !== "es") || (args.includes("--center") && !(c?.length === 2 && c.every(Number.isFinite)))) {
    console.error("usage: node packages/cli/src/qa-catalog.ts <existing adventure folder> [--lang en|es] [--center x,z]");
    process.exit(2);
  }
  const r = writeQaCatalog(dir, { lang, center: c ? { x: c[0]!, z: c[1]! } : undefined, log: (l) => console.error(l) });
  console.log(`${r.written.length} files written, ${r.kept.length} already there (kept as they are)`);
  for (const f of r.written) console.log(`  + ${f}`);
  for (const f of r.kept) console.log(`  = ${f}`);
}
