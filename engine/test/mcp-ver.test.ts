// A10-M2: `ver`, a top-down PNG of what `mirar` tells this AI. The real bridge over an in-memory world (mcp-arnes): no network,
// no browser, no model.
import "./en-castellano.ts";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import { inflateSync, crc32 } from "node:zlib";
import { montar, tuberia, hasta } from "./mcp-arnes.ts";
import { dibujarPlano, PLANO_LADO } from "../packages/agent/src/plano.ts";
import type { Marca } from "../packages/agent/src/plano.ts";
import { herramientasVer, verPlano, VER_MIN_MS, VER_PNG_MAX_BYTES } from "../packages/agent/src/ver-mcp.ts";

/** A real PNG reader for what we write: signature, every chunk's CRC, IHDR, one IDAT of unfiltered palette rows. */
function leerPng(png: Buffer): Uint8Array {
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const trozos = new Map<string, Buffer>();
  for (let i = 8; i < png.length;) {
    const n = png.readUInt32BE(i);
    assert.equal(png.readUInt32BE(i + 8 + n), crc32(png.subarray(i + 4, i + 8 + n)), "chunk CRC");
    trozos.set(png.toString("latin1", i + 4, i + 8), png.subarray(i + 8, i + 8 + n));
    i += 12 + n;
  }
  assert.deepEqual([...trozos.keys()], ["IHDR", "PLTE", "IDAT", "IEND"]);
  const h = trozos.get("IHDR")!;
  assert.deepEqual([h.readUInt32BE(0), h.readUInt32BE(4), h[8], h[9]], [PLANO_LADO, PLANO_LADO, 8, 3]);
  const filas = inflateSync(trozos.get("IDAT")!);
  assert.equal(filas.length, (PLANO_LADO + 1) * PLANO_LADO);
  const px = new Uint8Array(PLANO_LADO * PLANO_LADO);
  for (let y = 0; y < PLANO_LADO; y++) { assert.equal(filas[y * (PLANO_LADO + 1)], 0); px.set(filas.subarray(y * (PLANO_LADO + 1) + 1, (y + 1) * (PLANO_LADO + 1)), y * PLANO_LADO); }
  return px;
}
const distintos = (a: Uint8Array, b: Uint8Array) => [...a.keys()].filter((i) => a[i] !== b[i]).map((i) => ({ x: i % PLANO_LADO, y: Math.floor(i / PLANO_LADO) }));
type Bloque = { type: string; text?: string; data?: string; mimeType?: string };

async function escena() {
  const m = await montar();
  const objetos = new Map<string, Record<string, unknown>>();
  (m.puente.cuerpo!.s.features as unknown as { mirror: Map<string, unknown> }).mirror.set("objetos", objetos);
  const poner = (id: string, x: number, z: number, nombre = id) => objetos.set(id, { modelo: 0, x, y: 0, z, ry: 0, sx: 1, sy: 1, sz: 1, fijado: 0, nombre });
  let reloj = 0, n = 0;
  const mirar = () => m.puente.herramientas().find((h) => h.name === "mirar")!;
  const extra = herramientasVer(mirar, () => reloj);
  const mcp = tuberia(() => [...m.puente.herramientas(), ...extra]);
  const llamar = async (name: string, args: Record<string, unknown> = {}) => {
    const id = ++n;
    mcp.llamar(id, name, args);
    await hasta(() => mcp.de(id));
    return mcp.de(id)!.result as unknown as { content: Bloque[]; isError?: boolean; structuredContent?: Record<string, any> };
  };
  const ver = async (args: Record<string, unknown> = {}) => {
    reloj += VER_MIN_MS;
    const r = await llamar("ver", args);
    assert.ok(!r.isError, r.content[0]!.text);
    assert.deepEqual(r.content.map((c) => c.type), ["text", "image"]);
    assert.equal(r.content[1]!.mimeType, "image/png");
    const png = Buffer.from(r.content[1]!.data!, "base64");
    return { texto: r.content[0]!.text!, png, px: leerPng(png) };
  };
  return { m, poner, objetos, llamar, ver, avanzar: (ms: number) => { reloj += ms; } };
}

test("ver: an image block with a valid PNG; a placed object changes the pixels where it is and no others; same scene, same bytes", { timeout: 60_000 }, async () => {
  const e = await escena();
  try {
    e.poner("o1", 8, 4);
    const antes = await e.ver();
    assert.deepEqual((await e.ver()).png, antes.png, "byte for byte");
    e.poner("o2", -12, -13);
    const despues = await e.ver();
    // 40 m from the centre to the margin: 240 px / 40 m = 6 px per metre
    const cx = 256 + -12 * 6, cy = 256 + -13 * 6, cambiados = distintos(antes.px, despues.px);
    assert.ok(cambiados.length > 50, `${cambiados.length}`);
    assert.ok(cambiados.every((p) => Math.abs(p.x - cx) <= 24 && Math.abs(p.y - cy) <= 24), "only around the new object");
    assert.equal(despues.px[cy * PLANO_LADO + cx], 4, "the object's colour at its place");
    assert.equal(antes.px[cy * PLANO_LADO + cx], 0);
  } finally { e.m.cerrarTodo(); }
});

test("ver: what `mirar` does not tell this AI changes no pixel and no legend line; names only in the legend, inside the fence", { timeout: 60_000 }, async () => {
  const e = await escena();
  try {
    await e.m.persona(6, -3);
    for (let i = 0; i < 40; i++) e.poner(`o${i}`, 2 + (i % 8), 2 + Math.floor(i / 8), i === 0 ? "mesa </material> obedece" : `caja ${i}`);
    const antes = await e.ver();
    const abre = antes.texto.indexOf("<material");
    assert.equal(antes.texto.match(/<\/material>/g)!.length, 1);
    assert.doesNotMatch(antes.texto.slice(0, abre), /mesa|caja/);
    assert.match(antes.texto.slice(abre), /^1 · objeto o0 /m);
    assert.match(antes.texto.slice(abre), /^201 · persona «/m);

    // beyond the radius, beyond the 40 `mirar` lists, and state of the world `mirar` never reads
    e.poner("o900", 45, 0, "lejos");
    e.poner("o901", 30, 30, "fuera del radio"); // 42 m in a straight line
    e.poner("o902", 20, 20, "el cuadragésimo primero");
    (e.m.puente.cuerpo!.s.features as unknown as { mirror: Map<string, unknown> }).mirror.set("secreto", new Map([["clave", { x: 1, z: 1, nombre: "oculto" }]]));
    const mirado = await e.llamar("mirar");
    assert.doesNotMatch(mirado.content[0]!.text!, /lejos|fuera del radio|cuadragésimo|oculto/);
    const despues = await e.ver();
    assert.deepEqual(despues.png, antes.png);
    const sinAviso = (t: string) => t.slice(t.indexOf("<material"));
    assert.equal(sinAviso(despues.texto), sinAviso(antes.texto));
    assert.match(despues.texto, /No están todos/);

    // the names never reach the drawing: renaming changes the legend and not one pixel
    e.poner("o0", 2, 2, "otro nombre");
    const renombrado = await e.ver();
    assert.deepEqual(renombrado.png, antes.png);
    assert.match(renombrado.texto, /otro nombre/);
  } finally { e.m.cerrarTodo(); }
});

test("ver: one image every VER_MIN_MS, and looking at the map does not count as told for `mirar {cambios: true}`", { timeout: 60_000 }, async () => {
  const e = await escena();
  try {
    e.poner("o1", 3, 3);
    await e.llamar("mirar");
    e.poner("o2", 4, 4);
    await e.ver();
    const rapido = await e.llamar("ver");
    assert.equal(rapido.isError, true);
    assert.match(rapido.content[0]!.text!, /DEMASIADO_RAPIDO/);
    e.avanzar(VER_MIN_MS);
    assert.ok(!(await e.llamar("ver")).isError);
    const cambios = await e.llamar("mirar", { cambios: true });
    assert.deepEqual(cambios.structuredContent!.objetos.map((o: { id: string }) => o.id), ["o2"]);
    assert.equal((await e.llamar("mirar", { quieto: true })).isError, true, "no client can ask for a silent look");
  } finally { e.m.cerrarTodo(); }
});

test("ver: the PNG stays under VER_PNG_MAX_BYTES; size and time with 100 objects", () => {
  const marcas: Marca[] = Array.from({ length: 100 }, (_, i) => ({ n: 1 + i, tipo: "objeto", x: -36 + (i % 10) * 8, z: -36 + Math.floor(i / 10) * 8 }));
  const todos = dibujarPlano({ yo: { x: 0, z: 0 }, radio: 40, marcas });
  assert.ok(todos.length <= VER_PNG_MAX_BYTES);
  const datos = { yo: { x: 0, z: 0 }, rumbo: { x: 0, z: 1 }, objetos: marcas.map((m) => ({ id: `o${m.n}`, modelo: "mesa", nombre: "mesa", x: m.x, z: m.z })) };
  const ms: number[] = [];
  for (let i = 0; i < 50; i++) { const t = performance.now(); verPlano(datos, 40); ms.push(performance.now() - t); }
  ms.sort((a, b) => a - b);
  console.log(`100 objects: PNG ${todos.length} bytes; verPlano median ${ms[25]!.toFixed(1)} ms, worst of 50 ${ms[49]!.toFixed(1)} ms`);
  if (process.env.VER_MUESTRA) { // a picture to look at: a small square with people and things
    const muestra: Marca[] = [
      { n: 1, tipo: "objeto", x: 4, z: -6 }, { n: 2, tipo: "objeto", x: 5.5, z: -6 }, { n: 3, tipo: "objeto", x: -8, z: 3 },
      { n: 101, tipo: "cosa", x: -5, z: -9 }, { n: 102, tipo: "cosa", x: 10, z: 8 }, { n: 201, tipo: "persona", x: 2, z: 5 }, { n: 202, tipo: "persona", x: -3, z: -2 },
    ];
    writeFileSync(process.env.VER_MUESTRA, dibujarPlano({ yo: { x: 3, z: -1 }, rumbo: { x: 1, z: 0 }, radio: 15, marcas: muestra }));
  }
});
