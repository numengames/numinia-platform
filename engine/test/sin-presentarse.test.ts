// A connection that never says who it is stays at the door: it receives nothing of the world, nobody sees it, it cannot act, and it is
// closed. Otherwise a ban, «members only» and a removed AI would all be avoided by simply not sending IDENTITY.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WebSocket } from "ws";
import { startServer } from "../packages/server/src/server.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { decodeSnapshot, encodeInput, encodeIdentityRequest, MSG } from "../packages/net/src/index.ts";
import partes from "../features/servidor.ts";
import { sleep } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const ADMIN = "codigo-inventado-de-prueba", BLOQUE = "32fce59977a24c3c15eb40084c700c1537e59853747f92ce1d01c6fd65958588";
const hasta = async (f: () => boolean, que: string) => { for (let i = 0; i < 100; i++) { if (f()) return; await sleep(50); } assert.fail(`nunca: ${que}`); };

async function arrancar(extra: object = {}) {
  const raiz = carpeta("sin-presentarse-");
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 600_000, log: () => {}, secret: "secreto-inventado-de-prueba", construir: "todos", version: "prueba",
    datos: join(raiz, "datos"), subidas: join(raiz, "activos"), sesiones: null, admin: ADMIN, optimizar: false, features: partes, ...extra } as never);
  return { srv, base: `http://127.0.0.1:${srv.port}`, ws: `ws://127.0.0.1:${srv.port}/ws` };
}
/** `callado`: a client that never sends IDENTITY. */
async function cliente(url: string, o: { callado?: boolean; token?: string } = {}) {
  const ws = new WebSocket(url); ws.binaryType = "nodebuffer";
  let cb: (b: Uint8Array) => void = () => {}; const antes: Uint8Array[] = []; let puesto = false;
  const c = { ws, s: null as unknown as ClientSession, token: o.token ?? "", cierre: 0, tipos: [] as number[], ven: [] as number[], oido: [] as string[] };
  ws.on("message", (d: Buffer) => {
    const b = new Uint8Array(d); c.tipos.push(b[0]!);
    if (b[0] === MSG.SNAPSHOT) c.ven = decodeSnapshot(b)!.others.map((x) => x.id);
    if (puesto) cb(b); else antes.push(b);
  });
  ws.on("close", (code) => { c.cierre = code; }); ws.on("error", () => {});
  await new Promise<void>((ok) => ws.once("open", () => ok()));
  const t = { sentBytes: 0, send: (b: Uint8Array) => { if (ws.readyState === 1) ws.send(b); }, onMessage: (f: typeof cb) => { cb = f; puesto = true; for (const b of antes.splice(0)) f(b); } };
  c.s = new ClientSession(t as never, o.callado ? {} : { identity: { load: () => c.token, save: (x: string) => { c.token = x; } } });
  c.s.features.tap(((f: string, e: string, m: { texto?: string }) => { if (f === "chat" && m.texto) c.oido.push(m.texto); }) as never);
  await hasta(() => (o.callado ? c.s.entity >= 0 : !!c.s.who || c.cierre !== 0), "entrar");
  return c;
}
const decir = (c: Awaited<ReturnType<typeof cliente>>, texto: string) => c.s.features.send("chat", texto.startsWith("/") ? "decir" : "decirZona", { texto }); // the zone line reaches everybody, wherever they stand
const objetos = (srv: Awaited<ReturnType<typeof startServer>>) => [...(srv.inst.features.allState() as Iterable<[string, unknown]>)].filter(([k]) => /^objetos:o\d+$/.test(k)).length;
const subir = async (base: string, token: string, n: number) => {
  const glb = readFileSync("activos/casa/bloque.glb"), len = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + len).toString()); j.nodes[0].name = `prueba ${n}`;
  const t = Buffer.from(JSON.stringify(j)), jb = Buffer.alloc(Math.ceil(t.length / 4) * 4, 0x20); t.copy(jb);
  const b = Buffer.concat([glb.subarray(0, 20), jb, glb.subarray(20 + len)]); b.writeUInt32LE(b.length, 8); b.writeUInt32LE(jb.length, 12);
  return (await fetch(`${base}/a/${createHash("sha256").update(b).digest("hex")}.glb`, { method: "PUT", headers: { authorization: `Bearer ${token}` }, body: b })).status;
};

test("who never says who they are receives nothing, is seen by nobody and cannot act; saying it opens the door", async () => {
  const { srv, base, ws } = await arrancar();
  try {
    const ana = await cliente(ws), mudo = await cliente(ws, { callado: true });
    const e = mudo.s.entity, x0 = srv.inst.sim.tf.cols.x[e];
    decir(ana, "secreto de dentro"); await hasta(() => ana.oido.includes("secreto de dentro"), "ana se oye");
    mudo.ws.send(Buffer.from([MSG.FEATURE, 0, 0])); decir(mudo, "hola desde la puerta");
    for (let i = 1; i <= 20; i++) { mudo.ws.send(encodeInput(i, 127, 0)); await sleep(20); }
    await sleep(400);
    assert.deepEqual(mudo.tipos, [MSG.WELCOME], "only the welcome, which it needs in order to answer");
    assert.equal(srv.inst.sim.tf.cols.x[e], x0, "it does not move");
    assert.ok(!ana.ven.includes(e), "nobody sees it");
    assert.ok(!ana.oido.includes("hola desde la puerta"));
    assert.equal((await (await fetch(`${base}/health`)).json() as { conectados: number }).conectados, 1);
    // a slow page says it late: from then on it is one more person
    mudo.ws.send(encodeIdentityRequest(""));
    await hasta(() => !!mudo.s.who && mudo.tipos.includes(MSG.SNAPSHOT) && ana.ven.includes(e), "ya dentro");
    const orden: number[] = [MSG.CATALOG, MSG.IDENTITY].map((k) => mudo.tipos.indexOf(k));
    assert.ok(orden[0]! < orden[1]!, "the catalog still comes before the identity");
    decir(mudo, "ahora sí"); await hasta(() => ana.oido.includes("ahora sí"), "se le oye");
    const id = mudo.s.entity; mudo.ws.close(); await hasta(() => !ana.ven.includes(id), "se va");
  } finally { await srv.close(); }
});

test("the door closes on whoever stays silent, and lets go of their place", async () => {
  const { srv, ws } = await arrancar({ presentarseMs: 300, maxPlayers: 1 });
  try {
    const mudo = await cliente(ws, { callado: true });
    const lleno = new WebSocket(ws); const code = await new Promise((ok) => lleno.on("close", ok));
    assert.equal(code, 4004, "while it waits it takes a place: the limit is not avoided from the door");
    await hasta(() => mudo.cierre !== 0, "se le cierra"); assert.equal(mudo.cierre, 4005);
    const ana = await cliente(ws); await sleep(700);
    assert.equal(ana.cierre, 0, "who identified itself is never judged by this clock");
  } finally { await srv.close(); }
});

test("a banned person and a members-only world: neither silence nor uploads get past", async () => {
  const { srv, base, ws } = await arrancar();
  try {
    const duena = await cliente(ws), malo = await cliente(ws), otro = await cliente(ws);
    let oidas = duena.oido.length;
    decir(duena, `/dueño ${ADMIN}`); await hasta(() => duena.oido.length > oidas, "dueña");
    assert.equal(await subir(base, malo.token, 1), 201, "control: before the ban it may upload");
    decir(duena, `/vetar ${malo.s.who!.nombre} prueba`); await hasta(() => malo.cierre === 4003, "vetado fuera");
    assert.equal(await subir(base, malo.token, 2), 403, "banned: no uploads");
    oidas = duena.oido.length;
    decir(duena, "/solo-miembros sí"); await hasta(() => duena.oido.length > oidas, "solo miembros");
    const dentro = srv.inst.players().length;
    otro.ws.close(); await hasta(() => srv.inst.players().length < dentro, "otro se va");
    assert.equal(await subir(base, otro.token, 3), 403, "not a member: no uploads");
    assert.equal(await subir(base, duena.token, 4), 201, "control: the owner still may");
    const mudo = await cliente(ws, { callado: true }), n = objetos(srv);
    mudo.s.features.send("objetos", "colocar", { modelo: BLOQUE, x: 1, y: 0, z: 1, ry: 0, nombre: "", decorado: true, tipo: "modelo", ext: "glb", op: 1 } as never);
    decir(duena, "solo para miembros"); await sleep(500);
    assert.deepEqual(mudo.tipos, [MSG.WELCOME]); assert.equal(objetos(srv), n);
  } finally { await srv.close(); }
});

test("a refused AI ticket closes the connection", async () => {
  const { srv, ws } = await arrancar();
  try {
    for (const billete of ["a1.falso.falso", "a2.falso.falso"]) {
      const c = new WebSocket(ws); c.on("open", () => c.send(encodeIdentityRequest(billete)));
      assert.equal(await new Promise((ok) => { c.on("close", ok); setTimeout(() => ok("sigue abierta"), 3000); }), 4003, billete);
    }
  } finally { await srv.close(); }
});
