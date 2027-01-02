// A09-M5: tools/piernas.mjs, the runner of the browser legs, against a fake repository of tiny legs (no browser, no server).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { carpeta } from "./util/tmp.ts";

const GUION = new URL("../tools/piernas.mjs", import.meta.url).pathname;
function repo(piernas: Record<string, string>) {
  const raiz = carpeta("piernas-test-");
  mkdirSync(join(raiz, "tools/e2e-piernas"), { recursive: true });
  for (const [n, t] of Object.entries(piernas)) writeFileSync(join(raiz, "tools/e2e-piernas", `${n}.mjs`), t);
  return raiz;
}
const salida = (raiz: string) => join(raiz, "informe.json");
const args = (raiz: string, mas: string[]) => [GUION, "--raiz", raiz, "--salida", salida(raiz), ...mas];
const correr = (raiz: string, ...mas: string[]) => spawnSync(process.execPath, args(raiz, mas), { encoding: "utf8", timeout: 60000 });
const informe = (raiz: string) => JSON.parse(readFileSync(salida(raiz), "utf8"));
const vivo = (pid: number) => { try { return !/^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, "utf8")); } catch { return false; } };
const BIEN = `console.log("ok");`;

test("criterion 1: one entry per leg with result, seconds, load and commit; a cut pass goes on with --sigue", async () => {
  // «b» hangs the first time: the runner is cut there
  const raiz = repo({ a: `import { appendFileSync } from "node:fs"; appendFileSync("veces-a", "x"); console.log("ok");`,
    b: `import { existsSync, writeFileSync } from "node:fs"; if (!existsSync("visto")) { writeFileSync("visto", ""); setInterval(() => {}, 1000); } else console.log("ok");` });
  const primera = spawn(process.execPath, args(raiz, []), { stdio: "ignore" });
  const fuera = new Promise((ok) => primera.on("exit", ok));
  while (!existsSync(join(raiz, "visto"))) await new Promise((r) => setTimeout(r, 50));
  primera.kill("SIGTERM");
  assert.equal(await fuera, 130);
  const cortado = informe(raiz);
  assert.equal(cortado.piernas.a.resultado, "verde");
  assert.equal(cortado.piernas.b.resultado, "falta");
  assert.equal(correr(raiz, "--sigue").status, 0);
  const { piernas, resumen } = informe(raiz);
  assert.deepEqual([resumen.total, resumen.verde], [2, 2]);
  for (const p of Object.values(piernas) as any[]) assert.ok(p.segundos >= 0 && p.carga.length === 3 && typeof p.commit === "string");
  assert.equal(readFileSync(join(raiz, "veces-a"), "utf8"), "x", "a finished leg is not run again");
});

test("criterion 2: the folder is the list; what cannot run is «falta», a marked module is not a leg", () => {
  const raiz = repo({ nueva: BIEN, sinnavegador: `process.exit(2);`, muda: `export const x = 1;`, modulo: `// e2e-auxiliar\nexport const x = 1;` });
  assert.equal(correr(raiz, "nueva", "sinnavegador", "muda", "noexiste").status, 1);
  const { piernas } = informe(raiz);
  assert.deepEqual(Object.fromEntries(Object.entries(piernas).map(([k, v]: any) => [k, v.resultado])), { nueva: "verde", sinnavegador: "falta", muda: "falta", noexiste: "falta" });
  assert.deepEqual(correr(raiz, "--lista").stdout.trim().split("\n"), ["muda", "nueva", "sinnavegador", "3 legs"]);
});

test("criterion 3: a red one exits 1 after one repeat; green on the repeat is «inestable» and exits 0", () => {
  const raiz = repo({ roja: `console.log("no"); process.exit(1);`,
    coja: `import { existsSync, writeFileSync } from "node:fs"; console.log("x"); if (!existsSync("ya")) { writeFileSync("ya", ""); process.exit(1); }` });
  assert.equal(correr(raiz, "coja").status, 0);
  assert.equal(informe(raiz).piernas.coja.resultado, "inestable");
  assert.equal(correr(raiz, "roja").status, 1);
  assert.equal(informe(raiz).piernas.roja.resultado, "roja");
  assert.equal(informe(raiz).piernas.roja.intentos.length, 2);
});

test("criterion 4: several at once on different ports, and the time cap kills only what the leg started", async () => {
  const puertos = `import { writeFileSync, existsSync } from "node:fs";
const SP = Number(process.env.E2E_SERVER_PORT ?? 1), VP = Number(process.env.E2E_VITE_PORT ?? 2);
writeFileSync(process.argv[1] + ".puertos", JSON.stringify([SP, SP + 1, VP]));
const otra = process.argv[1].endsWith("uno.mjs") ? "dos.mjs.puertos" : "uno.mjs.puertos";
while (!existsSync(new URL(otra, import.meta.url))) await new Promise((r) => setTimeout(r, 50));
console.log("ok");`;
  // the hung leg leaves a child in a process group of its own, like a browser
  const colgada = `// e2e-tiempo: 1
import { spawn } from "node:child_process"; import { writeFileSync } from "node:fs";
const h = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { detached: true, stdio: "ignore" });
writeFileSync("hijo", String(h.pid)); setInterval(() => {}, 1000);`;
  const raiz = repo({ uno: puertos, dos: puertos, colgada });
  const ajeno = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  try {
    assert.equal(correr(raiz, "--a-la-vez", "2", "uno", "dos").status, 0, "each waits for the other: they ran together");
    const usados = readdirSync(join(raiz, "tools/e2e-piernas")).filter((f) => f.endsWith(".puertos")).flatMap((f) => JSON.parse(readFileSync(join(raiz, "tools/e2e-piernas", f), "utf8")));
    assert.equal(new Set(usados).size, 6, `ports overlap: ${usados}`);
    assert.equal(correr(raiz, "colgada").status, 1);
    assert.match(informe(raiz).piernas.colgada.motivo, /time cap of 1 s/);
    assert.equal(vivo(Number(readFileSync(join(raiz, "hijo"), "utf8"))), false, "the leg's child survived");
    assert.equal(vivo(ajeno.pid!), true, "a process of somebody else was killed");
  } finally { ajeno.kill("SIGKILL"); }
});
