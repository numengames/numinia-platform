// A05-M1: no uploaded file may bring the server down. A malformed .glb/.vrm/.trazo is refused with a reason (422), an
// unexpected failure while storing answers 500, and nothing is ever thrown or left unhandled. Fixtures are built here and
// damaged with a fixed seed; no third-party file is used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { startServer } from "../packages/server/src/server.ts";
import { Subidas } from "../packages/server/src/subidas.ts";
import type { Activos } from "../packages/server/src/activos.ts";
import { infoVrm } from "../packages/server/src/vrm.ts";
import { comprobarFichero, TRAZO_SCHEMA } from "../packages/net/src/ficheros.ts";
import { signer } from "../packages/server/src/secret.ts";
import { emitir, today } from "../packages/instance/src/identidad.ts";
import { sha } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const SECRETO = "una-clave-de-prueba-larga";
const BILLETE = emitir(signer(SECRETO), "abcdefgh2345", today());
const utf8 = (s: string) => new TextEncoder().encode(s);

/** A GLB with only its JSON chunk, whose text is `texto`. */
function glb(texto: string): Uint8Array {
  const t = utf8(texto), cuerpo = new Uint8Array(Math.ceil(t.length / 4) * 4).fill(0x20);
  cuerpo.set(t);
  const out = new Uint8Array(20 + cuerpo.length), dv = new DataView(out.buffer);
  [0x46546c67, 2, out.length, cuerpo.length, 0x4e4f534a].forEach((v, i) => dv.setUint32(i * 4, v, true));
  out.set(cuerpo, 20);
  return out;
}

const malla = () => ({ asset: { version: "2.0" }, accessors: [{ count: 36 }, { count: 3 }], images: [{}], meshes: [{ primitives: [{ mode: 4, indices: 0, attributes: { POSITION: 1 }, targets: [{}] }] }] });
const modelo = () => malla() as Record<string, unknown>;
const avatar0 = () => ({ ...malla(), extensions: { VRM: { meta: { title: "t", author: "a", licenseName: "CC0", commercialUssageName: "Allow", otherLicenseUrl: "" }, humanoid: { humanBones: [{ bone: "hips", node: 0 }] } } } }) as Record<string, unknown>;
const avatar1 = () => ({ ...malla(), extensions: { VRMC_vrm: { meta: { name: "t", authors: ["a"], licenseUrl: "https://vrm.dev/licenses/1.0/", commercialUsage: "corporation", allowRedistribution: true, otherLicenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/" }, humanoid: { humanBones: { hips: { node: 0 } } } } } }) as Record<string, unknown>;
const trazo = () => ({ schema: TRAZO_SCHEMA, pincel: "tubo", color: 3, grosor: 0.015, puntos: [[0, 0, 0, 1], [0.1, 0.2, 0.3, 0.5]] }) as Record<string, unknown>;

/** Deterministic random numbers (mulberry32). */
function semilla(s: number): (n: number) => number {
  return (n) => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) % n);
  };
}

/** JSON texts that replace one value of a good file. */
const RAROS = ["null", "true", "0", "-1", "1.5", "1e308", "1e999", '""', '"x"', '"__proto__"', "[]", "{}", "[null]", "[1,2]", '{"length":5}',
  '{"toString":1,"valueOf":1}', '[{"toString":1}]', '{"__proto__":{"a":1}}', '{"count":"36"}', `${"[".repeat(5000)}${"]".repeat(5000)}`];

/** The text of `base` with one value (anywhere in the tree) replaced, or one key removed. */
function estropearJson(base: unknown, azar: (n: number) => number): string {
  const sitios: [Record<string, unknown>, string][] = [];
  const recorrer = (v: unknown) => {
    if (typeof v !== "object" || v === null) return;
    for (const k of Object.keys(v)) { sitios.push([v as Record<string, unknown>, k]); recorrer((v as Record<string, unknown>)[k]); }
  };
  recorrer(base);
  const [obj, k] = sitios[azar(sitios.length)];
  if (azar(10) === 0) { delete obj[k]; return JSON.stringify(base); }
  obj[k] = "\u0001RARO";
  return JSON.stringify(base).replace('"\\u0001RARO"', () => RAROS[azar(RAROS.length)]);
}

function estropearBytes(b: Uint8Array, azar: (n: number) => number): Uint8Array {
  const out = new Uint8Array(azar(8) === 0 ? b.subarray(0, 1 + azar(b.length)) : b);
  for (let i = 1 + azar(4); i > 0; i--) out[azar(out.length)] = azar(256);
  return out;
}

const GENEROS: [string, () => Record<string, unknown>][] = [["glb", modelo], ["vrm", avatar0], ["vrm", avatar1], ["trazo", trazo]];
function mutado(i: number, azar: (n: number) => number): { ext: string; bytes: Uint8Array } {
  const [ext, base] = GENEROS[i % GENEROS.length];
  const empaquetar = (texto: string) => (ext === "trazo" ? utf8(texto) : glb(texto));
  const bytes = azar(4) === 0 ? estropearBytes(empaquetar(JSON.stringify(base())), azar) : empaquetar(estropearJson(base(), azar));
  return { ext, bytes };
}

async function servidor() {
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, construir: "todos", subidas: carpeta("subidas-a05-"), optimizar: false, log: () => {} });
  const subir = (b: Uint8Array, ext: string) => fetch(`http://127.0.0.1:${srv.port}/a/${sha(b)}.${ext}`, { method: "PUT", body: b as unknown as BodyInit, headers: { authorization: `Bearer ${BILLETE}` }, signal: AbortSignal.timeout(20_000) });
  return { srv, subir };
}

/** Counts what nobody handled, for the life of one test. */
function vigilar() {
  const sueltos: unknown[] = [];
  const apuntar = (e: unknown) => { sueltos.push(e); };
  process.on("uncaughtException", apuntar); process.on("unhandledRejection", apuntar);
  return { sueltos, soltar: () => { process.off("uncaughtException", apuntar); process.off("unhandledRejection", apuntar); } };
}

/** The files that used to end the process: valid containers, unexpected shapes. */
const VENENOS: [string, string, Uint8Array][] = [
  ["primitives is not a list", "vrm", glb(JSON.stringify({ ...avatar0(), meshes: [{ primitives: {} }] }))],
  ["a mesh that is null", "vrm", glb(JSON.stringify({ ...avatar0(), meshes: [null] }))],
  ["meshes is a number", "vrm", glb(JSON.stringify({ ...avatar0(), meshes: 7 }))],
  ["authors that cannot be joined", "vrm", glb(JSON.stringify({ ...avatar1(), extensions: { VRMC_vrm: { meta: { authors: [{ toString: 1, valueOf: 1 }] } } } }))],
  ["a brush name that cannot be written", "trazo", utf8(JSON.stringify({ ...trazo(), pincel: { toString: 1, valueOf: 1 } }))],
];

test("A05-M1: each file that used to end the process is refused 422 with a reason, and the server stays up", async () => {
  const { srv, subir } = await servidor(), v = vigilar();
  try {
    for (const [que, ext, b] of VENENOS) {
      const r = await subir(b, ext), cuerpo = await r.json();
      assert.equal(r.status, 422, `${que}: ${JSON.stringify(cuerpo)}`);
      assert.ok(typeof cuerpo.error === "string" && cuerpo.issues.length > 0, `${que}: a reason with paths`);
    }
    assert.equal((await fetch(`http://127.0.0.1:${srv.port}/health`)).status, 200);
    for (const [ext, b] of [["vrm", glb(JSON.stringify(avatar0()))], ["vrm", glb(JSON.stringify(avatar1()))], ["glb", glb(JSON.stringify(modelo()))], ["trazo", utf8(JSON.stringify(trazo()))]] as const) {
      const r = await subir(b, ext);
      assert.equal(r.status, 201, `a good .${ext} is still accepted: ${await r.text()}`);
    }
    assert.deepEqual(v.sueltos, []);
  } finally { v.soltar(); await srv.close(); }
});

test("A05-M1: infoVrm and comprobarFichero answer any shape with a Result, never a throw", () => {
  const azar = semilla(5052);
  for (let i = 0; i < 4000; i++) {
    const { ext, bytes } = mutado(i, azar);
    assert.doesNotThrow(() => { comprobarFichero(ext, bytes); if (ext !== "trazo") infoVrm(bytes); }, `mutation ${i} (.${ext}): ${new TextDecoder().decode(bytes).slice(0, 400)}`);
  }
  for (const texto of ["null", "7", '"x"', "[]"]) assert.equal(infoVrm(glb(texto)).ok, false, texto);
});

test("A05-M1: 10,000 damaged files through PUT: every one gets an HTTP answer, nothing is unhandled, /health still answers", { timeout: 300_000 }, async () => {
  const { srv, subir } = await servidor(), v = vigilar(), azar = semilla(1234);
  const estados = new Map<number, number>();
  let contestados = 0;
  try {
    const TOTAL = 10_000, A_LA_VEZ = 4; // SUBIDAS_A_LA_VEZ: more would only be told to wait
    for (let i = 0; i < TOTAL; i += A_LA_VEZ) {
      const tanda = Array.from({ length: Math.min(A_LA_VEZ, TOTAL - i) }, (_, k) => mutado(i + k, azar));
      await Promise.all(tanda.map(async ({ ext, bytes }, k) => {
        let r = await subir(bytes, ext);
        while (r.status === 503) { await r.text(); r = await subir(bytes, ext); } // the slot of the previous answer is still closing
        await r.text();
        contestados++; estados.set(r.status, (estados.get(r.status) ?? 0) + 1);
        assert.ok([200, 201, 422].includes(r.status), `mutation ${i + k} (.${ext}) → ${r.status}`);
      }));
      assert.deepEqual(v.sueltos, [], `unhandled after mutation ${i}`);
    }
    assert.equal(contestados, TOTAL);
    assert.ok((estados.get(422) ?? 0) > 1000 && (estados.get(201) ?? 0) > 100, `both ways are exercised: ${JSON.stringify([...estados])}`);
    assert.equal((await fetch(`http://127.0.0.1:${srv.port}/health`)).status, 200);
    console.log(`# answers: ${JSON.stringify([...estados])}; unhandled: ${v.sueltos.length}`);
  } finally { v.soltar(); await srv.close(); }
});

test("A05-M1: an unexpected failure while storing answers 500 and is logged, not left unhandled", async () => {
  const log: string[] = [], v = vigilar();
  const subidas = new Subidas({
    dir: carpeta("subidas-a05-500-"), activos: { buscar: () => { throw new Error("boom"); } } as unknown as Activos,
    quien: () => ({ who: { id: "a", nombre: "a" }, entity: -1 }), puede: () => true, log: (l) => log.push(l),
  });
  const http = createServer((req, res) => subidas.atender(req.method ?? "", req.url ?? "", req, res));
  await new Promise<void>((ok) => http.listen(0, "127.0.0.1", ok));
  try {
    const b = glb(JSON.stringify(modelo()));
    const r = await fetch(`http://127.0.0.1:${(http.address() as { port: number }).port}/a/${sha(b)}.glb`, { method: "PUT", body: b as unknown as BodyInit, headers: { authorization: "Bearer x" }, signal: AbortSignal.timeout(5000) });
    assert.equal(r.status, 500);
    assert.match((await r.json()).error, /no pudo guardar/);
    assert.ok(log.some((l) => /boom/.test(l)), "the cause is in the log");
    assert.deepEqual(v.sueltos, []);
  } finally { v.soltar(); http.closeAllConnections(); http.close(); }
});
