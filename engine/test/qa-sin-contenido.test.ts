// QA mode and content are apart: MOTOR_QA=1 measures and keeps reports and brings nobody and nothing. A world has the test
// adventures its own files declare (a dialogue option with `qa.prueba`). Minimal synthetic fixtures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listaDePruebas } from "../packages/server/src/qa-lista.ts";
import { crearQaAuto, AUTO_DETECTORES } from "../packages/server/src/qa-auto.ts";
import { startServer } from "../packages/server/src/server.ts";
import funciones from "../features/servidor.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { entrar, hasta } from "./mundo-arranque.ts";
import { registros } from "./util/jsonl.ts";

const dialogo = { entradas: [{ nodo: "a" }], nodos: { a: { texto: "Result?", opciones: [
  { texto: "Passes", accion: { tipo: "avanzar_paso", mision: "own-test" }, qa: { prueba: "own-step", veredicto: "pasa" } }] } } };
const OWN = {
  "misiones/own-test.json": { formato: "mision@1", id: "own-test", titulo: "Own test", descripcion: "A test.", requisitos: { misiones: [] }, pasos: [{ id: "own-step", tipo: "habla_con", texto: "Door: open it", pnj: "asker" }], recompensas: [], textos: { aceptada: "Yes.", completada: "Done." } },
  "misiones/not-a-test.json": { formato: "mision@1", id: "not-a-test", titulo: "Errand", descripcion: "An errand.", requisitos: { misiones: [] }, pasos: [{ id: "errand", tipo: "habla_con", texto: "Talk", pnj: "asker" }], recompensas: [], textos: { aceptada: "Yes.", completada: "Done." } },
  "pnj/asker.json": { formato: "pnj@1", id: "asker", nombre: "Asker", posicion: { x: 0, z: 0 }, dialogo },
};
const files = (folder: string) => Object.entries(OWN).filter(([f]) => f.startsWith(`${folder}/`)).map(([fichero, v]) => ({ fichero, texto: JSON.stringify(v) }));

test("the list of tests is what the world declares: nothing in an empty world, the world's own in its own", () => {
  const none = listaDePruebas(() => []);
  assert.deepEqual(none.claves, []);
  assert.equal(none.misionDe(AUTO_DETECTORES[0]), undefined);
  assert.deepEqual(none.pasosDe("own-test"), []);
  const own = listaDePruebas(files);
  assert.deepEqual(own.claves, ["own-step"]);
  assert.equal(own.misionDe("own-step"), "own-test");
  assert.deepEqual(own.pasosDe("own-test"), ["own-step"]);
  assert.deepEqual(own.pasosDe("not-a-test"), [], "an ordinary adventure is not a test adventure");
  assert.equal(own.nombreDe("own-step"), "Door");
  assert.equal(own.tituloDe("own-test"), "Own test");
  assert.doesNotThrow(() => listaDePruebas(() => [{ fichero: "pnj/x.json", texto: "{broken" }]));
  assert.doesNotThrow(() => crearQaAuto({ idioma: "en" }), "no list at all is fine");
});

test("a QA server adds no quest and nobody: an empty world stays empty, a world with its own files gets exactly those", async () => {
  const dir = mkdtempSync(join(tmpdir(), "qa-content-"));
  try {
    for (const [name, own] of [["empty", false], ["own", true]] as const) {
      const world = join(dir, name), log: string[] = [];
      mkdirSync(world);
      if (own) for (const [f, v] of Object.entries(OWN)) { mkdirSync(join(world, f.split("/")[0]!), { recursive: true }); writeFileSync(join(world, f), JSON.stringify(v)); }
      const before = readdirSync(world).sort();
      // fresh quest parts per server: the shipped ones read their world's files once per process
      const features = [...funciones.filter((p) => p.feature.id !== "pnj" && p.feature.id !== "misiones"), ...crearMisiones()];
      const srv = await startServer({ idioma: "en", port: 0, host: "127.0.0.1", statsMs: 60_000, secret: "una-clave-de-prueba-larga", qa: true, aventura: world, sesiones: join(dir, `${name}-log`), features, log: (l) => log.push(l) });
      try {
        assert.equal(((await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json()) as { qa: boolean }).qa, true);
        const loaded = log.filter((l) => /aventura: \d+ misiones/.test(l));
        if (own) assert.ok(loaded.length === 1 && loaded[0]!.includes("2 misiones, 1 personas, 0 cosas"), loaded.join("\n"));
        else assert.deepEqual(loaded, []);
        // measuring and reporting need no content: a walk the server sees and a tester's verdict both reach the session log
        const visitor = await entrar(`http://127.0.0.1:${srv.port}`);
        const walk = setInterval(() => visitor.s.tick(0, -127, 0), 33);
        const lines = () => registros(join(dir, `${name}-log`));
        try {
          visitor.s.report({ k: "prueba", clave: "own-step", veredicto: "pasa", qa: "movimiento" });
          await hasta(() => existsSync(join(dir, `${name}-log`)) && lines().some((l) => l.k === "auto" && l.clave === "andar") && lines().some((l) => l.k === "prueba"), () => `missing lines:\n${existsSync(join(dir, `${name}-log`)) ? JSON.stringify(lines()) : "no log"}`, 20_000);
        } finally { clearInterval(walk); visitor.close(); }
      } finally { await srv.close(); }
      assert.deepEqual(readdirSync(world).sort(), before, "the server writes no content into the world");
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
