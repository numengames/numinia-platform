// A05-M11: one list of routes (packages/server/src/rutas.ts) for every install. One test per criterion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { request } from "node:http";
import { startServer } from "../packages/server/src/server.ts";
import { puerta } from "../packages/server/src/portero-http.ts";
import { casa, caminosProxy, peticionLocal, RUTAS, rutasCaddy, tablaDoc } from "../packages/server/src/rutas.ts";
import { compose } from "../packages/server/src/mundo-extras.ts";
import partes from "../features/servidor.ts";

const lee = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const pide = (port: number, path: string, headers: Record<string, string> = {}) => new Promise<number>((ok, ko) => {
  request({ host: "127.0.0.1", port, path, headers, agent: false }, (r) => { r.resume(); ok(r.statusCode ?? 0); }).on("error", ko).end();
});

test("1: the proxy lines and the doc table come from the list", () => {
  assert.ok(lee("docs/extender/rutas-http.md").includes(`\n${tablaDoc()}\n`), "docs/extender/rutas-http.md: paste `node packages/server/src/rutas.ts --doc`");
  const sh = lee("deploy/instalar-motor.plantilla.sh");
  assert.match(sh, /^\$RUTAS$/m);
  assert.match(sh, /app\/packages\/server\/src\/rutas\.ts" "\$PORT"/);
  assert.deepEqual(sh.match(/^\thandle [^\n{]+\{/gm), null, "no route line written by hand");
});

test("2: measurements answer this machine only, unless opened on purpose", async () => {
  // another machine's socket, and the gatekeeper in front of an open world
  const de = (remoteAddress: string) => peticionLocal({ socket: { remoteAddress } as never, headers: { host: "127.0.0.1:8790" } });
  assert.deepEqual([de("127.0.0.1"), de("::ffff:127.0.0.1"), de("192.168.1.20"), de("172.17.0.1")], [true, true, false, false]);
  const mundo = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60000, log: () => {} });
  const porteria = puerta({ actual: () => mundo.port, despertar: async () => mundo.port });
  await new Promise<void>((ok) => porteria.listen(0, "127.0.0.1", ok));
  try {
    const p = (porteria.address() as { port: number }).port;
    assert.equal(await pide(p, "/metrics"), 200);
    assert.equal(await pide(p, "/metrics", { host: "motor.ejemplo.com" }), 403, "through the gatekeeper");
    assert.equal(await pide(p, "/health", { host: "motor.ejemplo.com" }), 200);
  } finally { porteria.close(); await mundo.close(); }
  for (const abiertas of [false, true]) {
    const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60000, log: () => {}, metricasAbiertas: abiertas });
    try {
      for (const ruta of ["/metrics", "/metrics.prom", "/sesiones"]) {
        assert.equal(await pide(srv.port, ruta), 200, `${ruta} from this machine`);
        const fuera = abiertas ? 200 : 403;
        assert.equal(await pide(srv.port, ruta, { "x-forwarded-for": "203.0.113.7" }), fuera, `${ruta} through a proxy`);
        assert.equal(await pide(srv.port, ruta, { host: "motor.ejemplo.com" }), fuera, `${ruta} by a public name`);
      }
      assert.equal(await pide(srv.port, "/health", { host: "motor.ejemplo.com" }), 200);
    } finally { await srv.close(); }
  }
  assert.match(compose({ build: "abc1234", commit: "a".repeat(40), imagen: "x" } as never), /MOTOR_METRICAS: abiertas/);
});

test("3: what an AI needs passes the proxy; measurements do not", () => {
  const caddy = rutasCaddy(8790);
  for (const c of ["/leeme-ia", "/llms.txt", "/manifiesto.json", "/status", "/ws", "/a/*", "/apps*", "/habitantes*", "/funciones*", "/bienes/comprobar"]) assert.ok(caddy.includes(`\thandle ${c} {\n\t\treverse_proxy 127.0.0.1:8790\n`), c);
  for (const c of ["/metrics", "/metrics.prom", "/sesiones", "/espejo/embed"]) assert.ok(!caminosProxy().some((p) => casa(p, c)), c);
});

/** Every path the server's sources compare with, plus the features' routes. */
function enElCodigo(features: string[]): string[] {
  const salida = new Set(features.map((r) => r.split(" ")[1].replace(/:[^/]+/, "x")));
  const dir = new URL("../packages/server/src/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.startsWith("portero") && f !== "rutas.ts")) {
    const t = readFileSync(new URL(f, dir), "utf8");
    for (const m of t.matchAll(/(?:\bpath (?:===|!==) |\bpath\.startsWith\(|\bRUTA = )"(\/[^"]*)"/g)) salida.add(m[1]);
    for (const m of t.matchAll(/\/\^\\\/([a-z][\w.-]*)/g)) salida.add(`/${m[1]}`);
  }
  return [...salida];
}
const juntos = (camino: string, p: string) => casa(camino, p) || camino.startsWith(`${p.replace(/\/$/, "")}/`) || camino === `${p}*`;
const sinFila = (codigo: string[], caminos: string[]) => codigo.filter((p) => !caminos.some((c) => juntos(c, p)));
const sinRuta = (codigo: string[], caminos: string[]) => caminos.filter((c) => c !== "/ws" && c !== "/" && /* the socket's upgrade and the page's root are no literal */ !codigo.some((p) => juntos(c, p)));

test("4: no route without its row and no row without its route", async () => {
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60000, log: () => {}, features: partes, secret: "una-clave-de-prueba-larga" });
  try {
    const codigo = enElCodigo(srv.inst.features.routes()), caminos = RUTAS.flatMap((r) => [...r.caminos]);
    assert.deepEqual(sinFila(codigo, caminos), [], "add its row to packages/server/src/rutas.ts");
    assert.deepEqual(sinRuta(codigo, caminos), [], "a row in rutas.ts that no code answers");
    assert.deepEqual(sinFila([...codigo, "/nueva"], caminos), ["/nueva"]);
    assert.deepEqual(sinRuta(codigo, [...caminos, "/fantasma"]), ["/fantasma"]);
    assert.deepEqual(sinFila(codigo, caminos.filter((c) => c !== "/llms.txt")), ["/llms.txt"]);
  } finally { await srv.close(); }
});
