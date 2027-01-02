import { test } from "node:test";
import assert from "node:assert/strict";
import { createWriteStream, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { finished } from "node:stream/promises";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { exportarMundo } from "../packages/server/src/mundo-zip.ts";
import { startServer } from "../packages/server/src/server.ts";
import { carpeta } from "./util/tmp.ts";

const ADMIN = "codigo-de-administracion-de-prueba";
const pieza = (version: number, max: number) => serverPart(defineFeature({
  id: "huerto", version, describe: "Prueba de restauración grande.",
  state: { describe: "Plantas.", persist: true, fields: { altura: { kind: "int", min: 0, max } },
    card: { role: "objeto", name: "Planta {key}", importance: 1 } },
}), () => {});
const tree = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .map((f) => join(f.parentPath, f.name).slice(dir.length)).sort();
const datosCon = (dir: string, plantas: number, altura: number) => {
  mkdirSync(dir, { recursive: true });
  const state = Array.from({ length: plantas }, (_, i) => [`p${i}`, { value: { altura } }]);
  writeFileSync(join(dir, "huerto.json"), JSON.stringify({ version: 2, state, store: [] }));
};

// MENOR-2: the sliced check answers exactly what the one-piece check answers, and hands the thread back between slices.
test("validar por tramos: same Result as preparar for good, rejected, unreadable and store-less data", async () => {
  const casos: [string, (d: string) => void][] = [
    ["bueno", (d) => datosCon(d, 1800, 3)],
    ["una planta fuera de rango al final", (d) => { datosCon(d, 1800, 3); const j = JSON.parse(readFileSync(join(d, "huerto.json"), "utf8")); j.state[1799][1].value.altura = 99; writeFileSync(join(d, "huerto.json"), JSON.stringify(j)); }],
    ["ilegible", (d) => { mkdirSync(d, { recursive: true }); writeFileSync(join(d, "huerto.json"), "{ no es json"); }],
    ["con almacén que la pieza no guarda", (d) => { datosCon(d, 3, 3); const j = JSON.parse(readFileSync(join(d, "huerto.json"), "utf8")); j.store = [["x", 1]]; writeFileSync(join(d, "huerto.json"), JSON.stringify(j)); }],
    ["vacío", (d) => mkdirSync(d, { recursive: true })],
  ];
  for (const [nombre, crear] of casos) {
    const d = carpeta("val-tramos-");
    crear(d);
    const partes = [pieza(2, 5)];
    const a = new FileStorage(d).preparar(partes);
    let cedidas = 0;
    const b = await new FileStorage(d).prepararPorTramos(partes, async () => { cedidas++; });
    assert.deepEqual(b, a, `${nombre}: same answer`);
    if (nombre === "bueno") assert.ok(cedidas >= 3, `1 800 entries must hand the thread back at least 3 times, did ${cedidas}`);
  }
});

// MENOR-2 item 4: two failed uploads in a row leave the live world untouched, the second does not inherit the first, the third (good) enters.
test("subidas: roto, luego datos que las piezas rechazan, luego uno bueno: el vivo no cambia hasta el bueno", async () => {
  const root = carpeta("val-subidas-");
  const vivo = join(root, "vivo", "datos");
  const zipDe = async (nombre: string, altura: number) => {
    const origen = join(root, `origen-${nombre}`); mkdirSync(origen, { recursive: true });
    const db = new FileStorage(origen); db.load("huerto");
    db.record("huerto", 2, { op: "s", key: "alta", value: { altura } }); await db.flush();
    const zip = join(root, `${nombre}.zip`), s = createWriteStream(zip);
    await exportarMundo(s, { datos: origen, subidas: null, aventura: null, entorno: null }, { build: "test", commit: null, imagen: null });
    s.end(); await finished(s);
    return readFileSync(zip);
  };
  const malas = await zipDe("malas", 8), buenas = await zipDe("buenas", 3);
  const roto = Buffer.from(buenas.subarray(0, Math.floor(buenas.length / 2)));
  mkdirSync(vivo, { recursive: true });
  let reinicios = 0;
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, datos: vivo, admin: ADMIN,
    version: "prueba", features: [pieza(2, 5)], reiniciar: () => { reinicios++; } });
  const subir = async (cuerpo: Buffer) => {
    const r = await fetch(`http://127.0.0.1:${srv.port}/mundo/zip`, { method: "PUT", headers: { authorization: `Bearer ${ADMIN}` }, body: cuerpo as BodyInit });
    return { status: r.status, cuerpo: await r.json() as { regla?: string; ok?: boolean } };
  };
  try {
    const antes = tree(join(root, "vivo"));
    const uno = await subir(roto);
    assert.equal(uno.status, 422, "a broken zip is refused");
    assert.deepEqual(tree(join(root, "vivo")), antes, "live world intact after the first failure");
    const dos = await subir(malas);
    assert.equal(dos.status, 422, "the second one is refused for its own reason");
    assert.equal(dos.cuerpo.regla, "piezas", `the second answer is about the pieces, not what the first left (${dos.cuerpo.regla})`);
    assert.notEqual(dos.cuerpo.regla, uno.cuerpo.regla);
    assert.deepEqual(tree(join(root, "vivo")), antes, "live world intact after the second failure");
    assert.equal(reinicios, 0);
    const tres = await subir(buenas);
    assert.equal(tres.status, 200, `the good one enters (${JSON.stringify(tres.cuerpo)})`);
    await new Promise((ok) => setTimeout(ok, 400));
    assert.equal(reinicios, 1, "one restart, after the good one only");
  } finally { await srv.close(); }
});
