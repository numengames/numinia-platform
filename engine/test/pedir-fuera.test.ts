// AC3-M1: the server never asks the machine itself or the network around it for an address somebody else wrote.
// Fake DNS and a site on this machine: nothing leaves for the internet.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { connect } from "node:net";
import type { AddressInfo } from "node:net";
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { crearPedir, esLoopback, esPublica } from "../packages/server/src/pedir-fuera.ts";
import type { Resolver } from "../packages/server/src/pedir-fuera.ts";
import { probarCon } from "../features/web/server.ts";
import { iniciarFuente } from "../packages/server/src/condiciones-fuente.ts";
import { cerebroClaude } from "../packages/agent/src/cerebro.ts";
import { pedirPaseToken } from "../packages/agent/src/pase-org.ts";

const PUBLICA = "93.184.215.14";
const vistos: string[] = [];
const sitio = createServer((req, res) => {
  vistos.push(`${req.headers.host}${req.url}`);
  const a = req.url ?? "";
  if (a.startsWith("/salta?")) { res.writeHead(302, { location: decodeURIComponent(a.slice(7)) }); return res.end(); }
  if (a === "/bucle") { res.writeHead(302, { location: "/bucle" }); return res.end(); }
  if (a === "/mudo") return;
  if (a === "/gzip") { res.writeHead(200, { "content-encoding": "gzip" }); return res.end(gzipSync(JSON.stringify({ hola: "ñ" }))); }
  if (a === "/bomba") { res.writeHead(200, { "content-encoding": "gzip" }); return res.end(gzipSync(Buffer.alloc(200_000))); }
  if (a === "/grande") { res.writeHead(200, { "content-length": 5000 }); return res.end(Buffer.alloc(5000)); }
  res.writeHead(200, { "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'" }); res.end("hola");
  return undefined;
});
await new Promise<void>((ok) => { sitio.listen(0, "127.0.0.1", ok); });
const PUERTO = (sitio.address() as AddressInfo).port;
after(() => { sitio.closeAllConnections(); sitio.close(); });

/** A DNS that answers from a table; a list of lists = a different answer each time it is asked. */
function dnsFalso(tabla: Record<string, string[][]>) {
  const preguntas: string[] = [];
  const resolver: Resolver = (host, _o, cb) => {
    const turno = preguntas.filter((h) => h === host).length, r = tabla[host];
    preguntas.push(host);
    if (!r) return cb(new Error(`ENOTFOUND ${host}`), []);
    cb(null, r[Math.min(turno, r.length - 1)].map((address) => ({ address, family: address.includes(":") ? 6 : 4 })));
  };
  return { resolver, preguntas };
}
/** A wire that notes the IP it was told to dial and lands on the site above. */
function red(tabla: Record<string, string[][]>) {
  const dns = dnsFalso(tabla), marcadas: string[] = [];
  const pedir = crearPedir({ resolver: dns.resolver, conectar: ((o: { host: string; lookup: (h: string, o: object, cb: (e: Error | null, d: { address: string }[]) => void) => void }, listo: (e: Error | null, s?: unknown) => void) => {
    o.lookup(o.host, { all: true }, (e, dirs) => {
      if (e) return listo(e);
      marcadas.push(dirs[0].address);
      const s = connect(PUERTO, "127.0.0.1", () => listo(null, s));
    });
  }) as never });
  return { pedir, marcadas, preguntas: dns.preguntas };
}
const O = { accept: "text/html", ms: 2000, saltos: 3, valida: () => "" };

test("AC3-M1: which addresses are public", () => {
  for (const ip of ["8.8.8.8", "93.184.215.14", "172.15.0.1", "172.32.0.1", "100.63.0.1", "100.128.0.1", "2606:4700::1111", "2a00:1450:4003::1", "::ffff:8.8.8.8", "64:ff9b::808:808"]) assert.equal(esPublica(ip), true, ip);
  for (const ip of ["0.0.0.0", "10.0.0.5", "100.64.0.1", "127.0.0.1", "127.9.9.9", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1", "192.0.0.192", "168.63.129.16", "198.18.0.1", "224.0.0.1", "255.255.255.255",
    "::", "::1", "fe80::1", "fe80::1%eth0", "fc00::1", "fd00:ec2::254", "ff02::1", "::ffff:127.0.0.1", "::ffff:a00:5", "::ffff:169.254.169.254", "::127.0.0.1", "64:ff9b::a9fe:a9fe", "64:ff9b:1::a00:5", "2002:7f00:1::", "2001::1", "2001:db8::1", "no-es-ip", ""]) assert.equal(esPublica(ip), false, ip);
  assert.ok(esLoopback("127.0.0.1") && esLoopback("::1") && esLoopback("::ffff:127.0.0.1") && !esLoopback("10.0.0.5"));
});

test("AC3-M1: no connection to a non-public address: by name, by number, by redirect, or when the DNS changes its answer", async () => {
  const r = red({ "publico.prueba": [[PUBLICA]], "dentro.prueba": [["10.0.0.5"]], "meta.prueba": [["169.254.169.254"]], "seis.prueba": [["::ffff:127.0.0.1", "fd00::1"]], "mixto.prueba": [["10.0.0.5", PUBLICA]], "cambia.prueba": [[PUBLICA], ["127.0.0.1"]] });
  vistos.length = 0;
  const no = async (url: string) => { const x = await r.pedir(url, O); assert.equal(x.ok, false, url); if (!x.ok) { assert.equal(x.por, "red"); assert.match(x.motivo, /no es una dirección pública/, url); } };
  for (const u of ["http://dentro.prueba/", "http://meta.prueba/", "http://seis.prueba/", `http://127.0.0.1:${PUERTO}/`, "http://2130706433/", "http://0x7f.1/", "http://10.0.0.5/", "http://169.254.169.254/latest/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://[fd00::1]/", "https://192.168.1.1/"]) await no(u);
  assert.deepEqual([vistos, r.marcadas], [[], []], "nothing was dialled");
  for (const destino of ["http://dentro.prueba/x", "http://127.0.0.1/x", "http://[::1]/x", "http://meta.prueba/x"]) await no(`http://publico.prueba/salta?${encodeURIComponent(destino)}`);
  assert.ok(vistos.every((v) => /^publico\.prueba(:80)?\/salta/.test(v)), "only the first hop was asked");
  // one question per connection, and the IP dialled is the one that was checked
  const antes = r.preguntas.length;
  assert.equal((await r.pedir("http://cambia.prueba/", O)).ok, true);
  assert.equal(r.preguntas.length, antes + 1);
  await no("http://cambia.prueba/");
  assert.equal((await r.pedir("http://mixto.prueba/", O)).ok, true);
  assert.ok(r.marcadas.length > 0 && r.marcadas.every((ip) => ip === PUBLICA));
});

test("AC3-M1: loopback only with the explicit option, private networks not even then (Node's own wire)", async () => {
  const { resolver } = dnsFalso({ "local.prueba": [["127.0.0.1"]], "dentro.prueba": [["10.0.0.5"]] });
  const cerrado = crearPedir({ resolver }), abierto = crearPedir({ resolver, loopback: true });
  for (const u of [`http://local.prueba:${PUERTO}/`, `http://127.0.0.1:${PUERTO}/`]) {
    vistos.length = 0;
    assert.equal((await cerrado(u, O)).ok, false); assert.equal(vistos.length, 0);
    assert.equal((await abierto(u, O)).ok, true); assert.equal(vistos.length, 1);
  }
  for (const u of ["http://dentro.prueba/", "http://10.0.0.5/"]) { const x = await abierto(u, O); assert.ok(!x.ok && /no es una dirección pública/.test(x.motivo)); }
  const meta = JSON.parse(readFileSync("docs/variables-entorno.json", "utf8")) as Record<string, { default: string }>;
  assert.match(meta.MOTOR_PEDIR_LOOPBACK.default, /unset/);
});

test("AC3-M1: a public site answers as before, with the same caps of time, hops and size", async () => {
  const { pedir } = red({ "publico.prueba": [[PUBLICA]], "otro.prueba": [[PUBLICA]] });
  const B = "http://publico.prueba", con = (maximo: number) => ({ ...O, maximo });
  const a = await pedir(`${B}/`, O);
  assert.ok(a.ok && a.estado === 200 && a.cabecera("x-frame-options") === "DENY" && a.cabecera("nada") === null && a.cuerpo.length === 0);
  const s = await pedir(`${B}/salta?/gzip`, con(1000));
  assert.ok(s.ok && s.cuerpo.toString() === "{\"hola\":\"ñ\"}", "relative redirect + gzip");
  const falla = async (ruta: string, o: Parameters<typeof pedir>[1], re: RegExp) => { const x = await pedir(`${B}${ruta}`, o); assert.ok(!x.ok && re.test(x.motivo), `${ruta}: ${JSON.stringify(x)}`); };
  await falla("/grande", con(4999), /pesa 5000 bytes/);
  await falla("/bomba", con(1000), /pesa más de 1000/);
  await falla("/mudo", { ...O, ms: 80 }, /tarda más/);
  vistos.length = 0;
  await falla("/bucle", O, /más de 3 redirecciones/); assert.equal(vistos.length, 4, "the first and three more");
  // the web screens: the site's headers; a hop off the list = refused; anything not public = «?»
  const probar = probarCon(pedir, () => ["publico.prueba"]);
  assert.deepEqual(await probar(`${B}/`), { xfo: "DENY", csp: "frame-ancestors 'none'" });
  assert.deepEqual(await probar(`${B}/salta?${encodeURIComponent("https://otro.prueba/")}`), { xfo: "deny", csp: null });
  assert.equal(await probar("http://10.0.0.5/"), null);
});

test("AC3-M1: the community's norms are not asked at a private address, whatever name it goes by", async () => {
  const lineas: string[] = [], r = red({ "normas.prueba": [["10.0.0.5"]] });
  const base = { capas: [{ capa: "casa", version: "1", puntos: [] }] } as never;
  const f = iniciarFuente({ pedir: r.pedir, dir: null, base, fuente: "https://normas.prueba/x?comunidad=numen", log: (l) => { lineas.push(l); }, poner: () => assert.fail("nothing to put") });
  assert.equal(await f.actualizar(), "fallo"); f.parar();
  assert.match(lineas.join("\n"), /no es una dirección pública/); assert.deepEqual(r.marcadas, []);
});

test("AC3-M1: a call with a key follows no redirect, and says so without the key", async () => {
  const CLAVE = "clave-de-prueba-no-real", TOKEN = `ntk_${"a".repeat(43)}`, llegadas: string[] = [];
  const s = createServer((req, res) => { llegadas.push(req.url ?? ""); if (req.url?.startsWith("/fin")) return res.end("{}"); res.writeHead(307, { location: "/fin" }); res.end(); return undefined; });
  await new Promise<void>((ok) => { s.listen(0, "127.0.0.1", ok); });
  const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  try {
    await assert.rejects(cerebroClaude({ clave: CLAVE, url }).pensar({ sistema: "s", mensajes: [{ role: "user", content: "a" }], herramientas: [] }), (e: Error) => /redirige/.test(e.message) && !e.message.includes(CLAVE));
    const p = await pedirPaseToken({ numiniaUrl: url, org: "org-1", agente: "ada", token: TOKEN })("mundo");
    assert.ok(!p.ok && p.motivo === "red" && /redirige/.test(p.texto) && !p.texto.includes(TOKEN));
    assert.deepEqual(llegadas, ["/messages", "/api/agents/pass"], "neither reached the second address");
  } finally { s.closeAllConnections(); s.close(); }
});

// Every way out of the code that runs on the server, reviewed one by one: file → how many lines, and why it is fine.
// A new one fails here. If somebody else can write the address, use pedir-fuera.ts; if it is fixed, `redirect: "manual"` when it
// carries a key, and then add it to this list.
const REVISADAS: Record<string, [number, string]> = {
  "packages/server/src/pedir-fuera.ts": [3, "the one door: public addresses only"],
  "packages/server/src/portero-http.ts": [2, "the doorman hands visitors to its own worlds: 127.0.0.1 and a port it chose"],
  "packages/server/src/sesiones-ver.ts": [1, "a command the operator runs, with the address they type"],
  "packages/server/src/swarm.ts": [1, "load test, run by hand"],
  "packages/server/src/mundo-pagina.ts": [2, "text of a page: the visitor's browser runs it"],
  "packages/server/src/portero-espera.ts": [1, "text of a page"],
  "packages/server/src/portero-medidas.ts": [1, "text of a page"],
  "packages/server/src/cable-ia.ts": [1, "hands a test's fetch to cerebro.ts"],
  "packages/agent/src/cerebro.ts": [1, "the model's fixed address; carries the key, follows no redirect"],
  "packages/agent/src/pase-org.ts": [2, "NUMINIA_URL, the operator's; carries the credential, follows no redirect"],
  "packages/agent/src/leer-mundo.ts": [1, "the bridge, on the AI owner's machine: only the world's own origin, 64 KiB (AC3-M3)"],
  "packages/cli/src/check.ts": [1, "switches fetch off"],
  "packages/cli/src/describe.ts": [1, "switches fetch off"],
  "packages/net/src/transporte.ts": [1, "WebSocket of the client to its world"],
};
const SALIDA = /(?<!typeof |-)\bfetch\b(?!\?|-)|\bnew (WebSocket|EventSource)\(|\b(import|require)\(\s*["'](node:)?(https?|http2|net|tls|dgram)["']|^import (?!type\b)(?!\{ (createServer|WebSocketServer)(, type \w+)* \}).*from "((node:)?(https?|http2|net|tls|dgram)|undici|ws)"/;
export function salidas(texto: string): number {
  return texto.split("\n").filter((l) => !/^\s*(\/\/|\/?\*)/.test(l) && SALIDA.test(l.replace(/(^|\s)\/\/ .*$/, ""))).length;
}

test("AC3-M1: a new way out of the server is not on the reviewed list", () => {
  const hay: Record<string, number> = {};
  for (const raiz of ["packages/server/src", "packages/agent/src", "packages/instance/src", "packages/feature/src", "packages/cli/src", "packages/net/src", "features"])
    for (const f of readdirSync(raiz, { recursive: true, encoding: "utf8" })) {
      if (!/\.(ts|mjs|js)$/.test(f)) continue;
      const n = salidas(readFileSync(`${raiz}/${f}`, "utf8"));
      if (n) hay[`${raiz}/${f}`] = n;
    }
  assert.deepEqual(hay, Object.fromEntries(Object.entries(REVISADAS).map(([f, [n]]) => [f, n])), "a way out changed: read the comment above REVISADAS");
  for (const l of ["const r = await fetch(u);", "const f = globalThis.fetch;", "import { request } from \"node:https\";", "import http from \"node:http\";", "const h = await import(\"node:http\");"]) assert.equal(salidas(l), 1, l);
  for (const l of ["// a page may fetch it", "import type { Server } from \"node:http\";", "import { createServer } from \"node:http\";", "let f: typeof fetch;"]) assert.equal(salidas(l), 0, l);
});
