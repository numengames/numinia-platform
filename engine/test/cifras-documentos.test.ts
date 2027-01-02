// The figures that AGENTS.md and the package READMEs quote, against the code they describe: the pinned reference
// fingerprint, the wire format, the budgets of the gates, and each README's «Depends on» against tools/layers.json.
// Only numbers and names are compared; the rules in the documents are never checked here. A failure names the file,
// the line, what the document says and what the code says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WIRE_FORMAT } from "../packages/net/src/index.ts";

type Hallazgo = { linea: number; m: RegExpExecArray };

function buscar(fichero: string, re: RegExp): Hallazgo {
  const lineas = readFileSync(fichero, "utf8").split("\n");
  for (let i = 0; i < lineas.length; i++) {
    const m = re.exec(lineas[i]);
    if (m) return { linea: i + 1, m };
  }
  assert.fail(`${fichero}: no encuentro la línea que cita la cifra (/${re.source}/); si la frase cambió, ajusta esta prueba`);
}

function igualQue(fichero: string, h: Hallazgo, citado: string, real: string, que: string): void {
  assert.equal(
    citado,
    real,
    `${fichero}:${h.linea}: ${que} dice «${citado}» y el código dice «${real}». Corrige la cifra en ${fichero}:${h.linea}.`,
  );
}

// The pinned reference fingerprint: the value the code asserts in test/engine.test.ts (the pin itself is checked there).
const pinHuella = (() => {
  const h = buscar("test/engine.test.ts", /assert\.equal\(hex\(h\), "([0-9a-f]{8})"\)/);
  return h.m[1];
})();

test("cifras: AGENTS.md cita la huella fijada del código", () => {
  const h = buscar("AGENTS.md", /reference fingerprint is pinned in a test \(`([0-9a-f]{8})`/);
  igualQue("AGENTS.md", h, h.m[1], pinHuella, "la huella de referencia");
});

test("cifras: AGENTS.md cita el formato de red del código", () => {
  const h = buscar("AGENTS.md", /reference fingerprint is pinned in a test \(.*wire format (\d+)/);
  igualQue("AGENTS.md", h, h.m[1], String(WIRE_FORMAT), "el formato de red (WIRE_FORMAT)");
});

test("cifras: packages/sim/README.md cita la huella fijada del código", () => {
  const f = "packages/sim/README.md";
  const h = buscar(f, /reference fingerprint \(`([0-9a-f]{8})`/);
  igualQue(f, h, h.m[1], pinHuella, "la huella de referencia");
});

test("cifras: packages/net/README.md cita WIRE_FORMAT del código", () => {
  const f = "packages/net/README.md";
  const h = buscar(f, /`WIRE_FORMAT` = (\d+)/);
  igualQue(f, h, h.m[1], String(WIRE_FORMAT), "WIRE_FORMAT");
});

test("cifras: presupuestos de AGENTS.md = los de las puertas", () => {
  const kbit = buscar("tools/gates.mjs", /kbit <= (\d+)/);
  const p99 = buscar("tools/gates.mjs", /r\.tickP99ms <= (\d+)/);
  const gz = buscar("tools/tamano.mjs", /TOPE_GZ = ([\d_]+);/);
  const tope = Number(gz.m[1].replace(/_/g, ""));

  const band = buscar("AGENTS.md", /bandwidth K=50 @10 Hz \| ≤ (\d+) kbit\/s/);
  igualQue("AGENTS.md", band, band.m[1], kbit.m[1], `el ancho de banda (tools/gates.mjs:${kbit.linea})`);

  const tick = buscar("AGENTS.md", /tick p99 ≤ (\d+) ms/);
  igualQue("AGENTS.md", tick, tick.m[1], p99.m[1], `el tick p99 (tools/gates.mjs:${p99.linea})`);

  const pagina = buscar("AGENTS.md", /page size before first draw \(D2\) \| ≤ (\d+(?:\.\d+)?) MB gz/);
  const bytes = Math.round(Number(pagina.m[1]) * 1_000_000);
  igualQue("AGENTS.md", pagina, String(bytes), String(tope), `la página (tools/tamano.mjs:${gz.linea}, bytes gz)`);
});

// «Depends on» in each package README must list exactly what tools/layers.json allows that package to import.
const PAQUETES = ["core", "schema", "ecs", "sim", "net", "feature", "client", "instance", "agent", "server", "cli", "relieve", "render"];
const capas = JSON.parse(readFileSync("tools/layers.json", "utf8")) as Record<string, unknown>;

for (const p of PAQUETES) {
  test(`cifras: packages/${p}/README.md «Depends on» = tools/layers.json`, () => {
    const f = `packages/${p}/README.md`;
    const h = buscar(f, /\*\*Depends on:\*\*/);
    const resto = h.m.input.slice(h.m.index + h.m[0].length);
    const citado = resto.split("(")[0].split(";")[0];
    const nombres = citado
      .split(/[,+]|\band\b/)
      .map((t) => t.replace(/[`.*]/g, "").trim())
      .filter((t) => PAQUETES.includes(t));
    const declarado = [...new Set(nombres)].sort();
    const permitido = Array.isArray(capas[p]) ? [...(capas[p] as string[])].sort() : null;
    assert.ok(permitido, `tools/layers.json: falta la capa «${p}»`);
    const bien = citado.includes("nothing") ? [] : permitido;
    assert.deepEqual(
      declarado,
      bien,
      `${f}:${h.linea}: «Depends on» dice [${declarado.join(", ")}] y tools/layers.json dice [${bien.join(", ")}]. Corrige la línea ${h.linea} de ${f}.`,
    );
  });
}
