// A05-M10: the security headers of the world's page. One source (cabeceras-pagina.ts) for the engine and for Caddy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { Pagina } from "../packages/server/src/pagina.ts";
import { cabecerasCaddy, cabecerasPagina, hashesDeGuiones } from "../packages/server/src/cabeceras-pagina.ts";
import { carpeta } from "./util/tmp.ts";

const hash = (t: string) => `'sha256-${createHash("sha256").update(t).digest("base64")}'`;
const directiva = (csp: string, n: string) => csp.split("; ").find((d) => d.startsWith(`${n} `)) ?? "";

test("scripts carry hashes, never unsafe-inline; a comment and a script with src are not hashed", () => {
  const html = '<!-- <script>x</script> --><script type="module" src="/a.js"></script><script>\r\nuno();\r\n</script >';
  assert.deepEqual(hashesDeGuiones(html), [hash("\nuno();\n")]);
  const h = cabecerasPagina(html), s = directiva(h["content-security-policy"], "script-src");
  assert.ok(s.includes(hash("\nuno();\n")) && s.includes("'self'"));
  assert.doesNotMatch(s, /unsafe-inline|'unsafe-eval'|https:|\*/);
  assert.equal(h["referrer-policy"], "strict-origin-when-cross-origin");
  for (const p of ["microphone=(self)", "display-capture=(self)", "xr-spatial-tracking=(self)", "fullscreen=*"]) assert.ok(h["permissions-policy"].includes(p), p);
});

test("frame-ancestors follows the embed mode", () => {
  assert.match(cabecerasPagina("")["content-security-policy"], /; frame-ancestors 'self'$/);
  const e = cabecerasPagina("", { embed: true });
  assert.doesNotMatch(e["content-security-policy"], /frame-ancestors/);
  assert.doesNotMatch(e["permissions-policy"], /self/);
});

test("the real index.html: every inline script is covered and it has no inline event handler", () => {
  const html = readFileSync(new URL("../apps/plaza/index.html", import.meta.url), "utf8");
  assert.ok(hashesDeGuiones(html).length > 0);
  assert.doesNotMatch(html.split(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script\b[^>]*>/gi).join(""), /<[^>]+\son[a-z]+\s*=/i);
});

test("the engine sends them with the page (also a 304), and a changed script or embed mode changes them by itself", () => {
  const dir = carpeta("cab-"), f = join(dir, "index.html");
  writeFileSync(f, "<title>x</title></head><script>a()</script>"); writeFileSync(join(dir, "a.js"), "1");
  const p = new Pagina(dir, { titulo: "<script>no()</script>", precomprimir: false });
  const pedir = (path: string, headers: Record<string, string> = {}) => {
    let codigo = 0, h: Record<string, string> = {};
    const res = { writeHead: (c: number, x: Record<string, string>) => { codigo = c; h = x; }, end: () => {} };
    assert.ok(p.servir("HEAD", path, { headers } as never, res as never));
    return { codigo, h, csp: h["content-security-policy"] };
  };
  const una = pedir("/");
  assert.ok(una.csp.includes(hash("a()")) && !una.csp.includes(hash("no()")));
  const otra = pedir("/", { "if-none-match": una.h.etag });
  assert.equal(otra.codigo, 304); assert.equal(otra.csp, una.csp);
  assert.equal(pedir("/a.js").csp, undefined);
  writeFileSync(f, "<title>x</title></head><script>b()</script>"); utimesSync(f, new Date(), new Date(Date.now() + 5000));
  assert.ok(pedir("/").csp.includes(hash("b()")));
  p.cors = () => true;
  assert.doesNotMatch(pedir("/").csp, /frame-ancestors/);
});

test("the Caddy lines say the same as the engine, and the installer writes them", () => {
  const html = "<script>a()</script>", lineas = cabecerasCaddy(html);
  for (const [n, v] of Object.entries(cabecerasPagina(html))) { assert.ok(lineas.includes(`header @pagina ${n} "${v}"`), n); assert.doesNotMatch(v, /["{}]/); }
  const instalador = readFileSync(new URL("../deploy/instalar-motor.plantilla.sh", import.meta.url), "utf8");
  assert.match(instalador, /app\/packages\/server\/src\/cabeceras-pagina\.ts" "\$PREFIX\/www\/index\.html"/);
  assert.match(instalador, /^\$CABECERAS$/m);
});
