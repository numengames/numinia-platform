// PUT /mundo/zip (mundo-zip.ts): one upload at a time, the busy mark released on every exit, and the loop gets a turn between
// unpacking the zip and checking its data. No server process: CopiaMundo behind a bare http server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createWriteStream, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CopiaMundo, exportarMundo, type OpcionesCopia } from "../packages/server/src/mundo-zip.ts";

const ADMIN = "codigo-de-administracion-de-prueba";
const MARCA = "marca-del-mundo-subido";

/** A world folder, a zip of another one, and a server whose only route is the upload. */
async function montar(o: Partial<OpcionesCopia> = {}, juntar = 1, antes: ((req: IncomingMessage) => Promise<void>) | null = null) {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "subida-"));
  const datos = join(dir, "mundo", "datos"), otro = join(dir, "otro");
  mkdirSync(datos, { recursive: true }); mkdirSync(otro);
  writeFileSync(join(otro, "objetos.json"), JSON.stringify({ marca: MARCA }));
  const w = createWriteStream(join(dir, "otro.zip"));
  await exportarMundo(w, { datos: otro, subidas: null, aventura: null, entorno: null }, { build: "test", commit: null, imagen: null });
  await new Promise<void>((ok) => w.end(ok));
  const zip = readFileSync(join(dir, "otro.zip"));
  let cambios = 0, avisar = (): void => {};
  const cambiado = new Promise<void>((ok) => { avisar = ok; });
  const copia = new CopiaMundo({
    datos, subidas: join(datos, "activos"), mundo: join(dir, "mundo"), admin: ADMIN, version: "test",
    vaciar: async () => {}, apagar: async () => { cambios++; }, reiniciar: () => avisar(), ...o,
  });
  // requests are held until `juntar` of them are in, then handed over in the SAME turn: two uploads at the same instant, for sure
  const espera: [IncomingMessage, ServerResponse][] = [];
  let faltan = juntar;
  const srv = createServer((req, res) => {
    espera.push([req, res]);
    if (--faltan > 0) return;
    faltan = 1;
    for (const [a, b] of espera.splice(0)) {
      const atender = () => copia.atender(a.method!, "/mundo/zip", a, b);
      if (antes) void antes(a).then(atender); else atender();
    }
  });
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const port = (srv.address() as { port: number }).port;
  const poner = (cuerpo: Buffer = zip, largo = cuerpo.length) => new Promise<{ s: number; t: string }>((ok, ko) => {
    const r = request({ port, host: "127.0.0.1", method: "PUT", path: "/mundo/zip", agent: false, headers: { authorization: `Bearer ${ADMIN}`, "content-length": largo } }, (res) => {
      let t = ""; res.setEncoding("utf8"); res.on("data", (c) => { t += c; }); res.on("end", () => ok({ s: res.statusCode!, t }));
    });
    r.on("error", ko);
    if (largo === cuerpo.length) r.end(cuerpo); else r.flushHeaders();
  });
  const cerrar = () => { srv.closeAllConnections(); srv.close(); rmSync(dir, { recursive: true, force: true }); };
  return { dir, datos, zip, port, poner, cerrar, cambiado, cambios: () => cambios };
}

test("a failed flush refuses the download before ZIP headers and allows recovery", async (t) => {
  let failed = true;
  const m = await montar({ vaciar: async () => { if (failed) throw new Error("storage offline"); } });
  t.after(m.cerrar);
  const download = () => fetch(`http://127.0.0.1:${m.port}/mundo/zip`, { headers: { authorization: `Bearer ${ADMIN}` } });
  const refused = await download();
  assert.equal(refused.status, 503);
  assert.equal(refused.headers.get("content-disposition"), null);
  assert.match(await refused.text(), /guardado/);
  failed = false;
  const restored = await download();
  assert.equal(restored.status, 200);
  assert.equal(restored.headers.get("content-type"), "application/zip");
  await restored.arrayBuffer();
});

test("subida: two uploads at the same instant: one gets in, the other is told it is busy", async () => {
  const m = await montar({}, 2);
  try {
    const r = await Promise.all([m.poner(), m.poner()]);
    assert.deepEqual(r.map((x) => x.s).sort(), [200, 409], JSON.stringify(r));
    assert.match(r.find((x) => x.s === 409)!.t, /otro mundo/);
    await m.cambiado;
    assert.equal(m.cambios(), 1);
  } finally { m.cerrar(); }
});

test("subida: after two at once that end refused, a third one gets in", async () => {
  const m = await montar({}, 2);
  try {
    const malo = Buffer.from("esto no es un zip");
    const r = await Promise.all([m.poner(malo), m.poner(malo)]);
    assert.deepEqual(r.map((x) => x.s).sort(), [409, 422], JSON.stringify(r));
    const [a, b] = await Promise.all([m.poner(), m.poner(malo)]); // the server pairs them again
    assert.deepEqual([a.s, b.s].filter((s) => s !== 409).length, 1, JSON.stringify([a, b]));
  } finally { m.cerrar(); }
});

test("subida: the busy mark is released when the disk has no room (507)", async () => {
  const m = await montar({ topes: { zip: 2 ** 60, entradas: 50, porFichero: 1 << 22, total: 1 << 23, ratio: 100 } });
  try {
    assert.equal((await m.poner(m.zip, 2 ** 50)).s, 507);
    assert.equal((await m.poner()).s, 200);
    await m.cambiado;
  } finally { m.cerrar(); }
});

test("subida: the busy mark is released when the world folder cannot be used (500)", async () => {
  const base = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "subida-500-"));
  const estorbo = join(base, "estorbo"); writeFileSync(estorbo, "un fichero donde iría la carpeta");
  const m = await montar({ mundo: join(estorbo, "mundo"), datos: join(estorbo, "mundo", "datos"), subidas: null });
  try {
    assert.equal((await m.poner()).s, 500);
    rmSync(estorbo);
    assert.equal((await m.poner()).s, 200);
    await m.cambiado;
  } finally { m.cerrar(); rmSync(base, { recursive: true, force: true }); }
});

test("subida: the busy mark is released when the check of the data throws", async () => {
  let veces = 0;
  const m = await montar({ validar: () => { if (veces++ === 0) throw new Error("se rompe"); return { ok: true, value: undefined }; } });
  try {
    assert.equal((await m.poner()).s, 500);
    assert.equal((await m.poner()).s, 200);
    await m.cambiado;
  } finally { m.cerrar(); }
});

test("subida: whoever uploaded leaves while the data is checked: the change still ends, the server is not left busy", async () => {
  let seguir = (): void => {}, dentro = (): void => {};
  const enValidar = new Promise<void>((ok) => { dentro = ok; });
  const m = await montar({ validar: () => new Promise((ok) => { seguir = () => ok({ ok: true, value: undefined }); dentro(); }) });
  try {
    const r = request({ port: m.port, host: "127.0.0.1", method: "PUT", path: "/mundo/zip", agent: false, headers: { authorization: `Bearer ${ADMIN}`, "content-length": m.zip.length } });
    r.on("error", () => {});
    r.end(m.zip);
    await enValidar;
    r.destroy();
    await new Promise((ok) => setTimeout(ok, 50));
    seguir();
    let reloj: NodeJS.Timeout | undefined;
    const llego = await Promise.race([m.cambiado.then(() => true), new Promise<boolean>((ok) => { reloj = setTimeout(() => ok(false), 2000); })]);
    clearTimeout(reloj);
    assert.ok(llego, "the swap and the restart happen although nobody is waiting for the answer");
  } finally { m.cerrar(); }
});

test("subida: a sender who left before the body was read does not leave the server busy", async () => {
  let primera = true, atendida = (): void => {};
  const yaFuera = new Promise<void>((ok) => { atendida = ok; });
  // the first request is handed over only once it is already aborted: what happens when the sender leaves during mkdir / statfs
  const m = await montar({}, 1, async (req) => {
    if (!primera) return;
    primera = false;
    await new Promise<void>((ok) => req.once("close", () => ok()));
    setImmediate(atendida);
  });
  try {
    const r = request({ port: m.port, host: "127.0.0.1", method: "PUT", path: "/mundo/zip", agent: false, headers: { authorization: `Bearer ${ADMIN}`, "content-length": m.zip.length } });
    r.on("error", () => {});
    r.flushHeaders();
    setTimeout(() => r.destroy(), 30);
    await yaFuera;
    await new Promise((ok) => setTimeout(ok, 200));
    const x = await m.poner();
    assert.equal(x.s, 200, x.t);
    await m.cambiado;
  } finally { m.cerrar(); }
});

test("subida: the loop gets a turn between unpacking the zip and checking its data", async (t) => {
  let turno = false, visto: boolean | null = null;
  const parse = JSON.parse;
  // the last synchronous thing of the unpacking is the parse of datos/*.json: a timer set there has fired only if the loop turned
  t.mock.method(JSON, "parse", (texto: string, r?: Parameters<typeof JSON.parse>[1]) => {
    if (texto.includes(MARCA)) setTimeout(() => { turno = true; }, 0);
    return parse(texto, r);
  });
  const m = await montar({ validar: () => { visto = turno; return { ok: true, value: undefined }; } });
  try {
    assert.equal((await m.poner()).s, 200);
    await m.cambiado;
    assert.equal(visto, true, "validar ran in the same turn of the loop as the end of the unpacking");
  } finally { m.cerrar(); }
});
