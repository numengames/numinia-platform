// AC3-M3: the bridge runs on the machine of whoever brings the AI, and the world it connects to may be a stranger's. So: a pass is asked only
// for the world in the settings or the one numinia.com serves at that address, never for the one the world claims to be; reading /status and
// /leeme-ia never leaves the world's origin; and those readings stop at 64 KiB. No real numinia.com: its answers are a fake fetcher.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { pedirPaseFirmado, pedirPaseToken } from "../packages/agent/src/pase-org.ts";
import { leerDelMundo, LECTURA_MAX } from "../packages/agent/src/leer-mundo.ts";

const TOKEN = `ntk_${"a".repeat(43)}`;
async function servidor(atiende: (q: IncomingMessage, r: ServerResponse) => void) {
  const visto: string[] = [], srv = createServer((q, r) => { visto.push(q.url ?? ""); atiende(q, r); });
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const host = `127.0.0.1:${(srv.address() as { port: number }).port}`;
  return { host, visto, cerrar: () => new Promise<void>((ok) => { srv.close(() => ok()); srv.closeAllConnections(); }) };
}
const mundo = (status: unknown) => servidor((q, r) => { if (q.url !== "/status" || status === null) { r.writeHead(404); return void r.end(); } r.end(JSON.stringify(status)); });

/** One connection attempt of the bridge: which worlds a pass was asked for, whether it was handed over, and the log. `sitios` = what numinia.com serves where. */
async function intento(o: { host: string; con: "clave" | "token"; mundo?: string; publicos?: Record<string, string>; mios?: Record<string, string> }) {
  const pedidos: string[] = [], rutas: string[] = [], log: string[] = [];
  let entradas = 0;
  const fetcher = (async (u: string, init?: RequestInit) => {
    const url = new URL(u); rutas.push(url.pathname);
    if (url.pathname === "/api/agents/pass") { pedidos.push((JSON.parse(String(init!.body)) as { aud: string }).aud); return Response.json({ pass: "a.b.c", exp: Math.floor(Date.now() / 1000) + 600 }); }
    if (url.pathname === "/api/agents/me") return Response.json({ enabled: true, worlds: Object.entries(o.mios ?? {}).map(([id, h]) => ({ id, ws: `wss://${h}/ws` })) });
    const id = url.pathname.replace("/api/mundos/", ""), h = o.publicos?.[id];
    return h ? Response.json({ worldId: id, url: `https://${h}/` }) : Response.json({ error: "not-found" }, { status: 404 });
  }) as typeof fetch;
  const org = { numiniaUrl: "https://numinia.prueba", org: "org-1", agente: "ada", fetcher };
  const puente = new PuenteMundo({
    url: `ws://${o.host}/ws`, id: "ada", log: (l) => log.push(l), ...(o.mundo ? { mundo: o.mundo } : {}),
    pedirPase: o.con === "token" ? pedirPaseToken({ ...org, token: TOKEN }) : pedirPaseFirmado({ ...org, firmar: () => "firma" }),
    abrir: () => { entradas++; const no = Promise.reject(new Error("no world here")); no.catch(() => {}); return { sentBytes: 0, send() {}, onMessage() {}, opened: no, closed: new Promise(() => {}), close() {} } as unknown as ReturnType<NonNullable<ConstructorParameters<typeof PuenteMundo>[0]["abrir"]>>; },
  });
  puente.arrancar();
  for (let i = 0; i < 500 && !log.some((l) => /vuelvo a probar/.test(l)); i++) await new Promise((r) => setTimeout(r, 10));
  puente.parar();
  return { pedidos, rutas, entradas, log: log.join("\n") };
}

test("criterion 1: a world that says it is another one gets no pass, with a key or with a token, and the log says what to put", async () => {
  const hostil = await mundo({ nombre: "Mundo A", mundoPase: "mundo-b" });
  try {
    for (const con of ["clave", "token"] as const) {
      const r = await intento({ host: hostil.host, con, publicos: { "mundo-b": "b.prueba" }, mios: { "mundo-b": "b.prueba" } });
      assert.deepEqual(r.pedidos, [], `${con}: no pass asked`);
      assert.equal(r.entradas, 0, "and no connection opened");
      assert.match(r.log, /no pido pase.*AGENTE_MUNDO.*numinia\.com\/mundos\/<id>/);
    }
  } finally { await hostil.cerrar(); }
});

test("criterion 1: settings and world that do not match → no pass; a claimed id that is not an id never reaches numinia.com", async () => {
  const otro = await mundo({ mundoPase: "mundo-b" }), raro = await mundo({ mundoPase: "../agents/me" });
  try {
    const r = await intento({ host: otro.host, con: "clave", mundo: "mundo-a" });
    assert.deepEqual(r.pedidos, []);
    assert.match(r.log, /AGENTE_MUNDO dice «mundo-a».*dice ser «mundo-b».*MUNDO_URL/);
    const s = await intento({ host: otro.host, con: "token", mios: { "mundo-a": otro.host } });
    assert.deepEqual(s.pedidos, [], "numinia.com and the world do not match either");
    assert.match(s.log, /MOTOR_PASE_MUNDO/);
    assert.deepEqual((await intento({ host: raro.host, con: "clave" })).rutas, []);
  } finally { await otro.cerrar(); await raro.cerrar(); }
});

test("criterion 4: today's settings keep working against one's own world: key, token (private world, silent /status) and AGENTE_MUNDO", async () => {
  const mio = await mundo({ mundoPase: "mundo-a" }), mudo = await mundo(null);
  try {
    assert.deepEqual((await intento({ host: mio.host, con: "clave", publicos: { "mundo-a": mio.host } })).pedidos, ["mundo-a"], "key, no AGENTE_MUNDO");
    assert.deepEqual((await intento({ host: mio.host, con: "token", mios: { otra: "x.prueba", "mundo-a": mio.host } })).pedidos, ["mundo-a"], "token, a world only its organization sees");
    assert.deepEqual((await intento({ host: mio.host, con: "token", publicos: { "mundo-a": mio.host } })).pedidos, ["mundo-a"], "token, a world outside the AI's list");
    assert.deepEqual((await intento({ host: mudo.host, con: "token", mios: { "mundo-a": mudo.host } })).pedidos, ["mundo-a"]);
    for (const h of [mio.host, mudo.host]) {
      const r = await intento({ host: h, con: "clave", mundo: "mundo-a" });
      assert.deepEqual(r.pedidos, ["mundo-a"], "AGENTE_MUNDO");
      assert.deepEqual(r.rutas, ["/api/agents/pass"], "and numinia.com is asked nothing else");
      assert.equal(r.entradas, 1);
    }
  } finally { await mio.cerrar(); await mudo.cerrar(); }
});

test("criterion 2: /status and /leeme-ia do not follow a redirect to another origin; one inside the world is followed", async () => {
  const local = await servidor((_q, r) => r.end("SECRETO-DEL-EQUIPO"));
  let destino = `http://${local.host}/privado`;
  const m = await servidor((q, r) => { if (q.url?.startsWith("/dentro")) return void r.end("La nota del mundo"); r.writeHead(302, { location: destino }); r.end(); });
  try {
    const nuevo = () => new PuenteMundo({ url: `ws://${m.host}/ws`, id: "ada", firmar: () => "x" });
    assert.doesNotMatch(await nuevo().leemeIA(), /SECRETO/);
    assert.deepEqual(await leerDelMundo(`ws://${m.host}/ws`, "/status", 3000), { status: 302, texto: "" });
    assert.deepEqual(local.visto, [], "nothing reached the other origin");
    destino = "/dentro";
    assert.match(await nuevo().leemeIA(), /La nota del mundo/);
    destino = "/bucle";
    assert.equal((await leerDelMundo(`ws://${m.host}/ws`, "/status", 3000)).status, 302, "a loop ends");
  } finally { await m.cerrar(); await local.cerrar(); }
});

test("criterion 3: /status and /leeme-ia are cut at 64 KiB and the rest is not read", async () => {
  const MIB = Buffer.alloc(1 << 20, 65);
  let enviados = 0;
  const m = await servidor((_q, r) => { let n = 0; const sigue = (): void => { while (n < 200 && !r.destroyed) { n++; enviados++; if (!r.write(MIB)) return void r.once("drain", sigue); } r.end(); }; sigue(); });
  try {
    for (const ruta of ["/status", "/leeme-ia"]) {
      enviados = 0;
      assert.equal((await leerDelMundo(`ws://${m.host}/ws`, ruta, 4000)).texto.length, LECTURA_MAX);
      assert.ok(enviados < 20, `${ruta}: ${enviados} MiB of 200 left the world`);
    }
    const p = new PuenteMundo({ url: `ws://${m.host}/ws`, id: "ada", firmar: () => "x" });
    enviados = 0;
    assert.match(await p.leemeIA(), /AAAA/);
    assert.ok(enviados < 20, `the bridge: ${enviados} MiB`);
  } finally { await m.cerrar(); }
});
