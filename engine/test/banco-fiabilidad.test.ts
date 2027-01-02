import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { avisoDispersionP99, rondas, TOPE_DISPERSION_P99 } from "../packages/server/src/bench.ts";
import { noComparables, SCHEMA } from "../tools/banco-comparar.mjs";

const raiz = join(import.meta.dirname, "..");

// A09-M12: the bench must not give a p99 that dances between rounds as reliable.
// Rounds of the audit's bad run (AUD-09 §3: p99 74 and 36 ms in rounds 3 and 4, the others 16–18 ms).
const DISPERSA = [74, 36, 16, 18, 17];
// Synthetic rounds: a steady machine (spread ~7 %), and the 92 % worst of the stored normal passes (MEDIDAS.md).
const NORMAL_1 = [10, 11, 9, 10.5, 9.5];
const NORMAL_3 = [2, 3, 4, 5, 11]; // sd ÷ median = 0,88
const JUSTO_SOBRE = [2, 3, 4, 5, 13]; // sd ÷ median = 1,10

test("A09-M12 bench: dispersed p99 rounds (the audit's bad run) are flagged NO FIABLE with the reason and the remedy", () => {
  const r = rondas(DISPERSA);
  assert.ok(r.dispersion > 1, `dispersión ${r.dispersion}`);
  const aviso = avisoDispersionP99({ tickConEnvioP99Ms: r, cicloP99Ms: r });
  assert.ok(aviso, "no hay aviso");
  assert.ok(aviso.startsWith("NO FIABLE"), aviso);
  assert.ok(aviso.includes("baila entre rondas") && aviso.includes(`tope ${(TOPE_DISPERSION_P99 * 100).toFixed(1)} %`), aviso);
  assert.ok(aviso.includes("--rounds 9") && aviso.includes("taskset"), aviso);
  // one dancing metric is enough: the cycle alone
  assert.ok(avisoDispersionP99({ tickConEnvioP99Ms: rondas(NORMAL_1), cicloP99Ms: r })?.startsWith("NO FIABLE"));
});

test("A09-M12 bench: normal p99 rounds stay reliable (no aviso), and the cap sits between stored normal and dispersed", () => {
  for (const normal of [NORMAL_1, NORMAL_3]) {
    const r = rondas(normal);
    assert.equal(avisoDispersionP99({ tickConEnvioP99Ms: r, cicloP99Ms: r }), null, `dispersión ${r.dispersion}`);
  }
  assert.ok(rondas(NORMAL_3).dispersion > 0.8 && rondas(NORMAL_3).dispersion < 1, `dispersión ${rondas(NORMAL_3).dispersion}`);
  assert.ok(rondas(JUSTO_SOBRE).dispersion > TOPE_DISPERSION_P99, `dispersión ${rondas(JUSTO_SOBRE).dispersion}`);
  assert.ok(rondas(DISPERSA).dispersion > TOPE_DISPERSION_P99 * 1.3, "la tanda de AUD-09 debe quedar bien por encima del tope");
  // no metric at all (a one-round report, or a file without them): nothing to judge
  assert.equal(avisoDispersionP99({}), null);
});


test("A09-M12 banco-comparar: a measure the bench called NO FIABLE is refused unless --forzar", () => {
  const informe = (fiable: boolean, avisos: string[]) => ({
    schema: SCHEMA, personas: 1000, ticks: 460, calentamiento: 60, rondas: 5, huella: "e1fe4763", fiable, avisos,
    entorno: { cpuModelo: "x", node: "v24" }, metricas: {},
  });
  const mala = informe(false, ["NO FIABLE: el p99 baila entre rondas (dispersión 138 %, tope 50 %)"]);
  const buena = informe(true, []);
  assert.deepEqual(noComparables(buena, informe(true, [])), []);
  const motivos = noComparables(buena, mala);
  assert.ok(motivos.some((m: string) => m.startsWith("nuevo: medida no fiable") && m.includes("baila")), motivos.join(" | "));
  assert.ok(noComparables(mala, buena).some((m: string) => m.startsWith("base: medida no fiable")));

  const dir = mkdtempSync(join(tmpdir(), "banco-fiab-"));
  try {
    const f = (n: string, o: unknown) => { const p = join(dir, n); writeFileSync(p, JSON.stringify(o)); return p; };
    const b = f("base.json", buena), m = f("mala.json", mala);
    const cli = (...a: string[]) => spawnSync(process.execPath, ["tools/banco-comparar.mjs", ...a], { cwd: raiz, encoding: "utf8" });
    const r0 = cli(b, m);
    assert.equal(r0.status, 2, r0.stdout);
    assert.match(r0.stderr, /medida no fiable/);
    // --forzar compares anyway, on purpose; the NO FIABLE warning travels with the report
    const r1 = cli(b, m, "--forzar");
    assert.notEqual(r1.status, 2, r1.stderr);
    assert.match(r1.stdout, /NO FIABLE/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
