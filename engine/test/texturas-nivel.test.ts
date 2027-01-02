// A04-M5 · a phone does not download desktop textures: copies of a .glb with its pictures at the tier's size, made once by the
// upload queue and sent for `?px=`; the top tier keeps the usual file byte for byte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Document } from "@gltf-transform/core";
import encodeJpeg, { init as initJpegEnc } from "@jsquash/jpeg/encode.js";
import encodePng, { init as initPngEnc } from "@jsquash/png/encode.js";
import { crearTienda } from "../apps/plaza/manifiesto.ts";
import { medidasImagen } from "../packages/net/src/ficheros.ts";
import { urlDeNivel } from "../packages/render/src/calidad.ts";
import { Activos } from "../packages/server/src/activos.ts";
import { CacheHashes, construirManifiesto } from "../packages/server/src/manifiesto.ts";
import { libreria } from "../packages/server/src/optimizar.ts";
import { ColaOptimizar, yaProbados } from "../packages/server/src/optimizar-cola.ts";
import { startServer } from "../packages/server/src/server.ts";
import { copiasGlb } from "../packages/server/src/texturas-nivel.ts";
import { sha } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const wasm = (m: string) => readFileSync(new URL(import.meta.resolve(m)));

function pintura(n: number) {
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data.set([x & 255, y & 255, (x ^ y) & 255, 255], (y * n + x) * 4);
  return { data, width: n, height: n };
}
async function fotos(n: number) {
  await initPngEnc(wasm("@jsquash/png/codec/pkg/squoosh_png_bg.wasm") as never);
  await initJpegEnc(new WebAssembly.Module(wasm("@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm")));
  return { png: new Uint8Array(await encodePng(pintura(n) as never)), jpg: new Uint8Array(await encodeJpeg(pintura(n) as never, { quality: 90 })) };
}
/** A grid of 3200 triangles with two pictures and, asked, a clip. */
async function modelo(imagenes: [Uint8Array, string][], clip = false): Promise<Uint8Array> {
  const l = (await libreria())!, doc = new Document(), buf = doc.createBuffer(), n = 40, pos: number[] = [], uv: number[] = [], ind: number[] = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) { pos.push(x / n, Math.sin(x / 5) / 9, y / n); uv.push(x / n, y / n); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x; ind.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const acc = (type: "VEC3" | "VEC2" | "SCALAR", array: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>) => doc.createAccessor().setType(type).setArray(array).setBuffer(buf);
  const escena = doc.createScene();
  for (const [bytes, mime] of imagenes) {
    const tex = doc.createTexture().setImage(bytes).setMimeType(mime);
    const prim = doc.createPrimitive().setAttribute("POSITION", acc("VEC3", new Float32Array(pos))).setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv)))
      .setIndices(acc("SCALAR", new Uint16Array(ind))).setMaterial(doc.createMaterial().setBaseColorTexture(tex));
    escena.addChild(doc.createNode().setMesh(doc.createMesh().addPrimitive(prim)));
  }
  if (clip) {
    const s = doc.createAnimationSampler().setInput(acc("SCALAR", new Float32Array([0, 1]))).setOutput(acc("VEC3", new Float32Array([0, 0, 0, 0, 1, 0])));
    doc.createAnimation().addSampler(s).addChannel(doc.createAnimationChannel().setSampler(s).setTargetNode(escena.listChildren()[0]).setTargetPath("translation"));
  }
  return l.io.writeBinary(doc);
}
async function mirar(glb: Uint8Array) {
  const doc = await (await libreria())!.io.readBinary(glb), r = doc.getRoot();
  return {
    lados: r.listTextures().map((t) => { const m = medidasImagen(t.getMimeType() === "image/jpeg" ? "jpg" : t.getMimeType().slice(6), t.getImage()!)!; return Math.max(m.ancho, m.alto); }),
    triangulos: r.listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices()!.getCount() / 3, 0),
    nodos: r.listNodes().length, animaciones: r.listAnimations().length,
  };
}

test("4096 textures: the low tiers get none above their cap, same triangles and nodes; the top tier the usual file; lods too", async () => {
  const f = await fotos(4096), original = await modelo([[f.png, "image/png"], [f.jpg, "image/jpeg"]]), h = sha(original), dir = carpeta("glbpx-");
  writeFileSync(join(dir, `${h}.glb`), original);
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, subidas: dir, features: [], log: () => {}, optimizar: true });
  const get = async (ruta: string) => { const r = await fetch(`http://127.0.0.1:${srv.port}${ruta}`); return { r, b: new Uint8Array(await r.arrayBuffer()) }; };
  try {
    await srv.optimizar.esperar();
    const opt = join(dir, "optimizados"), ligera = join(opt, `${h}.glb`), siempre = existsSync(ligera) ? new Uint8Array(readFileSync(ligera)) : original;
    const alto = await get(urlDeNivel(`/a/${h}.glb`, "A"));
    assert.deepEqual(alto.b, siempre);
    const ref = await mirar(siempre);
    for (const [nivel, tope] of [["B", 1024], ["C", 512], ["D", 512]] as const) {
      const c = await get(urlDeNivel(`/a/${h}.glb`, nivel)), m = await mirar(c.b);
      assert.equal(c.r.headers.get("x-optimizado"), `px${tope}`);
      assert.deepEqual(m.lados, [tope, tope]);
      assert.deepEqual([m.triangulos, m.nodos], [ref.triangulos, ref.nodos]);
    }
    const lod = await get(`/a/${h}.lod1.glb?px=512`);
    assert.deepEqual((await mirar(lod.b)).lados, [512, 512]);
    // the page: the manifest names each copy's hash, and the store accepts what `?px=` sends
    const activos = new Activos(null, dir), man = await construirManifiesto("z", [{ modelo: h }], activos, new CacheHashes(null));
    const tienda = crearTienda({ origen: "", fetch: (async (u: string) => (u === "/manifiesto.json" ? new Response(JSON.stringify(man)) : new Response((await get(u)).b))) as never });
    assert.equal(Math.max(...(await mirar(new Uint8Array((await tienda.leer(`/a/${h}.glb?px=512`))!))).lados), 512);
    assert.deepEqual(new Uint8Array((await tienda.leer(`/a/${h}.glb`))!), siempre);
    // made once
    assert.ok(yaProbados(opt).has(`${h}.glb`));
    assert.equal(new ColaOptimizar(activos, () => {}, true).repasar(), 0);
  } finally { await srv.close(); }
});

test("while the copy is being made the original goes, kept by the page only minutes", async () => {
  const f = await fotos(1100), original = await modelo([[f.png, "image/png"]]), h = sha(original), dir = carpeta("glbpx-espera-");
  writeFileSync(join(dir, `${h}.glb`), original);
  const a = new Activos(null, dir);
  a.copiaPendiente = () => true;
  let cabeceras: Record<string, string> = {};
  const res = { writeHead: (_s: number, c: Record<string, string>) => { cabeceras = c; }, end: () => {} };
  a.servir(`/a/${h}.glb`, res as never, true, undefined, undefined, undefined, "px=512");
  assert.match(cabeceras["cache-control"], /max-age=300/);
  assert.equal(cabeceras["content-length"], String(original.length));
});

test("what cannot be shrunk stays and is said; unknown extensions (an avatar's) and clips come through", async () => {
  const f = await fotos(1100), ktx = new Uint8Array(64); ktx.set([0xab, 0x4b, 0x54, 0x58]);
  const r = await copiasGlb(await modelo([[ktx, "image/ktx2"]]));
  assert.deepEqual(r.copias, []); assert.match(r.motivo!, /ktx2/);
  assert.match((await copiasGlb(new Uint8Array(40))).motivo!, /no es un \.glb/);
  const animado = await modelo([[f.jpg, "image/jpeg"]], true);
  const b = Buffer.from(animado), n = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + n).toString());
  json.extensionsUsed = ["VRMC_vrm"]; json.extensions = { VRMC_vrm: { specVersion: "1.0", humanoid: { hips: 0 } } };
  let texto = JSON.stringify(json); texto += " ".repeat((4 - (Buffer.byteLength(texto) % 4)) % 4);
  const cab = Buffer.from(b.subarray(0, 20)), vrm = Buffer.concat([cab, Buffer.from(texto), b.subarray(20 + n)]);
  vrm.writeUInt32LE(vrm.length, 8); vrm.writeUInt32LE(Buffer.byteLength(texto), 12);
  const c = (await copiasGlb(new Uint8Array(vrm))).copias.find((x) => x.px === 512)!;
  const fuera = Buffer.from(c.bytes), salida = JSON.parse(fuera.subarray(20, 20 + fuera.readUInt32LE(12)).toString());
  assert.deepEqual(salida.extensions, json.extensions);
  assert.equal((await mirar(c.bytes)).animaciones, 1);
});
