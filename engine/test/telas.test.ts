// TEX1: fabrics on things. The catalogue (features/objetos/telas.json) names eight CC0 fabrics, each a 512 px WebP colour map and
// relief map under activos/telas/, served by their sha256; a thing's `tela` picks one; the page fetches the code and the textures only
// when a thing wears one; a phone loads the colour map only and holds a few. These tests pin: the files (hash, size, licence line),
// the maths of texture density (metres, not UVs), the video-memory budget per tier against limits.json, the state field and its wire
// into the drawing, the QA swatch row, and that nothing of it is in the first load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { objetos, TELAS } from "../features/objetos/feature.ts";
import { aDibujo } from "../features/objetos/client.ts";
import catalogo from "../features/objetos/telas.json" with { type: "json" };
import { TELAS_MAX, TELA_PX, anisotropia, bytesTelas, bytesTextura, conLustre, conRelieve, ejeDominante, uvEnMundo } from "../packages/render/src/telas-politica.ts";
import { claveTela } from "../packages/render/src/telas-vista.ts";
import type { Nivel } from "../packages/render/src/calidad.ts";
import { codigo } from "./util/fuente.ts";

const leer = (r: string) => readFileSync(new URL(`../${r}`, import.meta.url));
const claves = Object.keys(catalogo.telas);
type F = { nombre: string; color: string; normal: string; metros: number; rugosidad: number; brillo?: number; ficheros: string[]; licencia: string; fuente: string };
const telas = catalogo.telas as Record<string, F>;

/** The size of a lossy WebP (VP8) from its header; null when it is not one. */
function medidaWebp(b: Buffer): { w: number; h: number } | null {
  if (b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WEBP" || b.toString("latin1", 12, 16) !== "VP8 ") return null;
  return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
}

test("the catalogue and the state field name the same eight fabrics (+ «ninguna»), the seven asked for among them", () => {
  assert.deepEqual([...TELAS], ["ninguna", ...claves]);
  for (const pedida of ["algodon", "lino", "lana", "vaquero", "cuero", "terciopelo", "lona"]) assert.ok(claves.includes(pedida), pedida);
  assert.equal(objetos.state!.fields.tela.kind, "enum");
});

test("every fabric file is where the catalogue says, its name is its sha256, 512 px or less, small, CC0 and listed in the licence file", () => {
  const lic = leer("activos/telas/LICENCIAS.md").toString("utf8");
  let total = 0;
  for (const [id, t] of Object.entries(telas)) {
    assert.equal(t.licencia, "CC0-1.0", id);
    assert.match(t.fuente, /^https:\/\/polyhaven\.com\/a\/[a-z0-9_]+$/, id);
    assert.ok(t.metros > 0 && t.rugosidad >= 0 && t.rugosidad <= 1, id);
    assert.equal(t.ficheros.length, 2, id);
    for (const [campo, ruta] of [["color", t.ficheros[0]], ["normal", t.ficheros[1]]] as const) {
      const b = leer(ruta);
      assert.equal(`${createHash("sha256").update(b).digest("hex")}.webp`, t[campo], `${id}.${campo}: the name is the sha256 of the bytes (/a/<sha256>.webp)`);
      const m = medidaWebp(b);
      assert.ok(m && m.w <= TELA_PX && m.h <= TELA_PX && m.w === m.h, `${id}.${campo}: a square WebP of at most ${TELA_PX} px, got ${JSON.stringify(m)}`);
      assert.ok(b.length < 110_000, `${id}.${campo}: ${b.length} bytes`);
      assert.ok(lic.includes(ruta.split("/").pop()!), `${ruta} is listed in activos/telas/LICENCIAS.md with its source`);
      total += statSync(new URL(`../${ruta}`, import.meta.url)).size;
    }
    assert.ok(lic.includes(t.fuente.split("/").pop()!), `${id}: its source asset is named in the licence file`);
  }
  assert.ok(total < 1_000_000, `all sixteen files together weigh ${total} bytes (they are fetched one fabric at a time, only the ones a thing wears)`);
  assert.match(lic, /CC0 1\.0/);
  assert.match(leer("REUSE.toml").toString("utf8"), /activos\/telas\/\*\*/);
});

test("texture density comes from metres: the same fabric draws the same weave size on a small cushion and a big banner, with or without UVs", () => {
  // a unit box face looking up (+y) with its four corners; the thing is 0.9 × 0.3 × 0.9 m, the tile 0.45 m
  const pos = [-0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5], nor = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  const uv = uvEnMundo(pos, nor, [0.9, 0.3, 0.9], 0.45);
  assert.deepEqual([...uv].map((v) => +v.toFixed(4)), [-1, -1, 1, -1, 1, 1, -1, 1], "0.9 m across = two tiles of 0.45 m");
  const doble = uvEnMundo(pos, nor, [1.8, 0.6, 1.8], 0.45);
  assert.deepEqual([...doble].map((v) => +v.toFixed(4)), [-2, -2, 2, -2, 2, 2, -2, 2], "twice as big = twice as many tiles: same weave size");
  // a side face (+z normal) projects on x,y; a +x face on z,y
  assert.equal(ejeDominante(0, 0, -1), 2); assert.equal(ejeDominante(1, 0, 0), 0); assert.equal(ejeDominante(0.2, -0.9, 0.2), 1);
  assert.equal(ejeDominante(0.7, 0.7, 0), 1, "a tie goes to the top");
  const lado = uvEnMundo([-0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5], [0, 0, 1, 0, 0, 1, 0, 0, 1], [1, 1.8, 0.06], 0.5);
  assert.deepEqual([...lado].map((v) => +v.toFixed(4)), [-1, -1.8, 1, -1.8, 1, 1.8], "a banner 1 × 1.8 m shows 2 × 3.6 tiles of 0.5 m");
  // a model drawn through a relative matrix (a part moved 1 m up inside the thing): the points are measured in the thing
  const rel = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1];
  assert.deepEqual([...uvEnMundo([0, 0, 0], [0, 0, 1], [1, 1, 1], 0.5, rel)].map((v) => +v.toFixed(4)), [0, 2]);
  assert.equal(uvEnMundo([], [], [1, 1, 1], 1).length, 0, "an empty mesh is not an error");
});

test("the cache key steps in 6 % of scale: dragging the scale handle does not rebuild the coordinates on every frame", () => {
  assert.equal(claveTela("lana", 1, 1, 1), claveTela("lana", 1.01, 1, 0.99));
  assert.notEqual(claveTela("lana", 1, 1, 1), claveTela("lana", 1.5, 1, 1));
  assert.notEqual(claveTela("lana", 1, 1, 1), claveTela("lino", 1, 1, 1));
  assert.doesNotThrow(() => claveTela("lana", 0, -1, NaN));
});

test("phone budget: a tier holds few fabrics, colour map only below tier A, and all of them stay under 5 % of its texture memory (limits.json)", () => {
  const lim = JSON.parse(leer("limits.json").toString("utf8")).limits as { axis: string; scope: string; key: string; value: number }[];
  const tope = (n: Nivel) => lim.find((x) => x.axis === "device" && x.scope === n && x.key === "texture_memory")!.value * 1024 * 1024;
  assert.equal(bytesTextura(512), 1_398_101, "512² RGBA8 with its mips");
  for (const n of ["A", "B", "C", "D"] as const) {
    const usado = bytesTelas(TELAS_MAX[n], n);
    assert.ok(usado <= tope(n) * 0.05, `${n}: ${(usado / 1048576).toFixed(1)} MB of ${(tope(n) / 1048576).toFixed(0)} MB`);
  }
  assert.ok(TELAS_MAX.D <= TELAS_MAX.C && TELAS_MAX.C <= TELAS_MAX.A, "weaker tiers never hold more");
  assert.deepEqual((["A", "B", "C", "D"] as const).map(conRelieve), [true, false, false, false], "the relief map and the velvet's sheen are a desktop's");
  assert.deepEqual((["A", "B", "C", "D"] as const).map(conLustre), [true, false, false, false]);
  assert.ok(anisotropia("C") === 1 && anisotropia("A") > 1);
  // all eight on screen at once, on a phone: colour maps only
  assert.equal(bytesTelas(8, "C"), 8 * bytesTextura(512));
  assert.ok(bytesTelas(8, "C") < 12 * 1048576, "eight fabrics at once cost a phone under 12 MB of video memory");
  assert.ok(claves.length <= TELAS_MAX.B, "the eight fabrics of the catalogue fit a tier-B/C phone together");
});

test("the state field rides into the drawing; «ninguna» or nothing leaves the model's own material", () => {
  const base = { modelo: "ab", x: 1, y: 0, z: 2, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 };
  assert.equal(aDibujo({ ...base, tela: "lana" }).tela, "lana");
  assert.equal(aDibujo({ ...base, tela: "ninguna" }).tela, undefined);
  assert.equal(aDibujo({ ...base }).tela, undefined);
  assert.equal("tela" in aDibujo({ ...base, tela: "" }), false);
});

test("the QA world has the swatch row near where people appear: eight fabrics, a cushion and a banner each, all in range and not solid", () => {
  const filas = leer("plantillas/qa-range/datos/objetos.jsonl").toString("utf8").trim().split("\n").map((l) => JSON.parse(l));
  const cosas = filas.filter((f) => f.op === "s" && f.value?.tela).map((f) => f.value);
  assert.equal(cosas.length, 16);
  assert.deepEqual([...new Set(cosas.map((c) => c.tela))].sort(), [...claves].sort(), "every fabric of the catalogue is on show");
  for (const c of cosas) {
    assert.ok(TELAS.includes(c.tela));
    assert.ok(Math.hypot(c.x - 0, c.z - 2) < 20, `${c.nombre} is ${Math.hypot(c.x, c.z - 2).toFixed(1)} m from the spawn (0, 2)`);
    assert.equal(c.solido, false, `${c.nombre}: walked through, not bumped into`);
  }
  assert.equal(cosas.filter((c) => /cushion$/.test(c.nombre)).length, 8);
  assert.equal(cosas.filter((c) => /banner$/.test(c.nombre)).length, 8);
  const pruebas = JSON.parse(leer("packages/server/src/qa-pruebas.json").toString("utf8")).pruebas as { clave: string; es: string; en: string; juez: string }[];
  assert.ok(pruebas.some((p) => p.clave === "telas" && p.es && p.en), "the QA checklist has its step for them");
});

test("nothing of it is in the first load: the page imports neither the code nor the catalogue statically", () => {
  const vista = leer("packages/render/src/telas-vista.ts").toString("utf8");
  assert.ok(!/^import\s+(?!type)[^;]*["']\.\/telas\.ts["']/m.test(codigo("packages/render/src/telas-vista.ts")), "telas-vista.ts only imports telas.ts with import()");
  assert.match(vista, /import\("\.\/telas\.ts"\)/);
  assert.ok(!/^import\s+(?!type)[^;]*["']\.\/telas\.ts["']/m.test(codigo("packages/render/src/index.ts")), "index.ts never imports telas.ts");
  const main = leer("apps/plaza/main.ts").toString("utf8");
  assert.ok(!/^import[^;\n]*telas\.json/m.test(codigo("apps/plaza/main.ts")), "main.ts never imports the catalogue statically");
  assert.match(main, /import\("\.\.\/\.\.\/features\/objetos\/telas\.json"\)/);
  assert.ok(!/^import[^;\n]*telas\.json/m.test(codigo("features/objetos/feature.ts")), "the feature keeps only the list of keys (a few bytes)");
});
