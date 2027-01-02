// The image's own tools (copia | comprobar | importar) speak the world's language: its ficha, else MOTOR_IDIOMA, else Spanish as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PassThrough, Readable } from "node:stream";
import { comprobar, copia, importar } from "../packages/server/src/mundo-cli.ts";
import { carpeta } from "./util/tmp.ts";

function salida() {
  let err = "", out = "";
  const o = new PassThrough();
  o.on("data", (c: Buffer) => { out += c.toString("latin1"); });
  return { s: { out: o, err: (l: string) => { err += `${l}\n`; } }, err: () => err, out: () => out, bytes: o };
}
function mundo(idioma: string | undefined) {
  const raiz = carpeta("cli-idioma-");
  mkdirSync(join(raiz, "aventura"));
  mkdirSync(join(raiz, "datos"));
  writeFileSync(join(raiz, "aventura", "ficha.json"), JSON.stringify({ formato: "ficha@1", nombre: "Plaza", descripcion: "Un sitio", ...(idioma ? { idioma } : {}) }));
  writeFileSync(join(raiz, "datos", "objetos.json"), "{}");
  return raiz;
}
async function zipDe(raiz: string): Promise<Buffer> {
  const trozos: Buffer[] = [], o = new PassThrough();
  o.on("data", (c: Buffer) => trozos.push(c));
  assert.equal(await copia(raiz, { out: o, err: () => {} }), 0);
  return Buffer.concat(trozos);
}
const basura = () => Readable.from([Buffer.from("esto no es un zip, ni de lejos ni de cerca")]);

test("copia, comprobar and importar speak an English world's language; a Spanish one keeps Spanish", async () => {
  for (const [idioma, hecho, vale, dentro, lleno] of [
    ["en", /copy: \d+ world files/, /^ok: /, /^imported: /, /import: .* is not empty .*only import into an empty folder/],
    [undefined, /copy: \d+ world files/, /^ok: /, /^imported: /, /import: .* is not empty/],
    ["es", /copia: \d+ ficheros del mundo/, /^vale: /, /^importado: /, /importar: .* no está vacía/],
  ] as const) {
    const raiz = mundo(idioma), c = salida();
    assert.equal(await copia(raiz, c.s), 0);
    assert.match(c.err(), hecho);
    const zip = await zipDe(raiz), v = salida();
    assert.equal(await comprobar(Readable.from([zip]), v.s), 0, v.err());
    assert.match(v.out(), vale);
    const i = salida(), destino = carpeta("cli-destino-");
    assert.equal(await importar(Readable.from([zip]), destino, i.s), 0, i.err());
    assert.match(i.out(), dentro);
    const otra = salida();
    assert.equal(await importar(Readable.from([zip]), raiz, otra.s), 1);
    assert.match(otra.err(), lleno);
  }
});

test("a zip that cannot be read: MOTOR_IDIOMA says the language, without it Spanish as before", async () => {
  const antes = process.env.MOTOR_IDIOMA;
  try {
    delete process.env.MOTOR_IDIOMA;
    const es = salida();
    assert.equal(await comprobar(basura(), es.s), 1);
    assert.match(es.err(), /^no vale: no es un zip .*\(regla: no-es-zip\)/);
    process.env.MOTOR_IDIOMA = "en";
    const en = salida();
    assert.equal(await comprobar(basura(), en.s), 1);
    assert.match(en.err(), /^not valid: it is not a zip .*\(rule: no-es-zip\)/);
    const im = salida();
    assert.equal(await importar(basura(), carpeta("cli-destino-"), im.s), 1);
    assert.match(im.err(), /^import: not valid: it is not a zip/);
  } finally {
    if (antes === undefined) delete process.env.MOTOR_IDIOMA; else process.env.MOTOR_IDIOMA = antes;
  }
});
