// A04-M4: the budget of an uploaded model (packages/server/src/presupuesto-glb.ts, subidas.ts): warning, refusal, only new files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { juzgarModelo, medirModelo, PRESUPUESTO } from "../packages/server/src/presupuesto-glb.ts";
import { Activos } from "../packages/server/src/activos.ts";
import { Subidas } from "../packages/server/src/subidas.ts";
import { carpeta } from "./util/tmp.ts";
import { unidades } from "./util/coste.ts";

const TOPE_MEDIR = 10; // CPU units (test/util/coste.ts), several times what it costs today

const raiz = new URL("..", import.meta.url).pathname;
const tmp = () => carpeta("presupuesto-");

/** The header of a PNG: all that is read to know its size. */
function png(lado: number): Buffer {
  const b = Buffer.alloc(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]); b.write("IHDR", 12);
  b.writeUInt32BE(lado, 16); b.writeUInt32BE(lado, 20);
  return b;
}
function glb(tris: number, lado: number, relleno = 0): Uint8Array {
  const img = png(lado), bin = Buffer.alloc(Math.ceil((img.length + relleno) / 4) * 4); img.copy(bin);
  const texto = JSON.stringify({ asset: { version: "2.0" }, buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteLength: img.length }],
    images: [{ bufferView: 0, mimeType: "image/png" }], accessors: [{ count: tris * 3 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], nodes: [{ mesh: 0 }] });
  const json = Buffer.from(texto.padEnd(Math.ceil(texto.length / 4) * 4)), out = Buffer.alloc(28 + json.length + bin.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  out.writeUInt32LE(bin.length, 20 + json.length); out.writeUInt32LE(0x004e4942, 24 + json.length); bin.copy(out, 28 + json.length);
  return out;
}

async function puerta(dir: string) {
  const subidas = new Subidas({ dir, activos: new Activos(null, dir), quien: () => ({ who: { id: "a", nombre: "a" }, entity: 1 }), puede: () => true });
  const s = createServer((req, res) => subidas.atender(req.method!, req.url!, req, res));
  await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
  const { port } = s.address() as { port: number };
  const subir = (b: Uint8Array) => fetch(`http://127.0.0.1:${port}/a/${createHash("sha256").update(b).digest("hex")}.glb`, { method: "PUT", headers: { authorization: "Bearer x" }, body: b as Uint8Array<ArrayBuffer> });
  return { subir, cerrar: () => { s.closeAllConnections(); s.close(); } };
}

test("good, too many triangles, too big a texture: three results, saying has, fits and how to fix in both languages", async () => {
  const dir = tmp(), p = await puerta(dir);
  try {
    const bueno = await p.subir(glb(1000, 1024));
    assert.equal(bueno.status, 201); assert.equal((await bueno.json()).aviso, undefined);
    for (const [b, es, en] of [
      [glb(2_000_001, 1024), /tiene 2\.000\.001 triángulos y caben 2\.000\.000: redúcelos/, /has 2,000,001 triangles and 2,000,000 fit: reduce them/],
      [glb(1000, 16384), /mide 16384 px de lado y caben 8192 px: reduce/, /is 16384 px on a side and 8192 px fit: shrink/],
    ] as const) {
      const r = await p.subir(b), j = await r.json();
      assert.equal(r.status, 422); assert.match(j.porIdioma.es, es); assert.match(j.porIdioma.en, en); assert.ok(j.error.includes(j.porIdioma.es) && j.error.includes(j.porIdioma.en));
    }
    assert.equal(readdirSync(dir).filter((f) => f.endsWith(".glb")).length, 1, "a refused file is not stored");
  } finally { p.cerrar(); }
});

test("two steps: a warning goes in; the numbers are those of limits.json, estimated and with a source", async () => {
  const p = await puerta(tmp());
  try {
    const r = await p.subir(glb(150_000, 4096)), j = await r.json();
    assert.equal(r.status, 201); assert.match(j.aviso.es, /150\.000 triángulos y caben 100\.000/); assert.match(j.aviso.en, /4096 px on a side and 2048 px fit/);
  } finally { p.cerrar(); }
  const en = juzgarModelo({ ...PRESUPUESTO_EXACTO });
  assert.equal(en.rechazo, null, "exactly at the cap still goes in");
  const lim = JSON.parse(readFileSync(join(raiz, "limits.json"), "utf8")).limits as { key: string; value: number; state: string; source?: string }[];
  for (const [clave, k] of [["triangulos", "triangles"], ["texturaPx", "texture_px"], ["texturaMB", "texture_mb"]] as const) {
    for (const [escalon, s] of [["aviso", "warn"], ["tope", "max"]] as const) {
      const e = lim.find((x) => x.key === `upload_model_${k}_${s}`);
      assert.equal(e?.value, PRESUPUESTO[clave][escalon]); assert.equal(e?.state, "estimated"); assert.ok(e?.source);
    }
  }
});
const PRESUPUESTO_EXACTO = { triangulos: PRESUPUESTO.triangulos.tope, texturaPx: PRESUPUESTO.texturaPx.tope, texturaMB: PRESUPUESTO.texturaMB.tope };

test("every model the engine ships goes in without a refusal", () => {
  const modelos = ["activos", "plantillas"].flatMap((d) => (readdirSync(join(raiz, d), { recursive: true }) as string[]).filter((f) => /\.(glb|vrm)$/.test(f)).map((f) => join(d, f)));
  assert.ok(modelos.length > 10, `${modelos.length}`);
  for (const f of modelos) {
    const c = medirModelo(new Uint8Array(readFileSync(join(raiz, f))));
    assert.ok(c, f); assert.equal(juzgarModelo(c).rechazo, null, `${f}: ${JSON.stringify(c)}`);
  }
});

test("what a world already has is not measured: a heavy file on disk is still there and still accepted", async () => {
  const dir = tmp(), b = glb(2_000_001, 16384), h = createHash("sha256").update(b).digest("hex");
  writeFileSync(join(dir, `${h}.glb`), b);
  const p = await puerta(dir);
  try {
    assert.ok(new Activos(null, dir).buscar(h, "glb"));
    const r = await p.subir(b);
    assert.equal(r.status, 200); assert.equal((await r.json()).nuevo, false);
  } finally { p.cerrar(); }
});

test("measuring a 12 MB file takes well under a tick (50 ms)", (t) => {
  const b = glb(1000, 1024, 12 * 1024 * 1024 - 1024);
  medirModelo(b);
  let c: ReturnType<typeof medirModelo> | undefined;
  const u = unidades(() => { c = medirModelo(b); });
  t.diagnostic(`12 MB: ${u.toFixed(2)} CPU units`);
  assert.equal(c?.triangulos, 1000); assert.ok(u < TOPE_MEDIR, `${u} units`);
});
