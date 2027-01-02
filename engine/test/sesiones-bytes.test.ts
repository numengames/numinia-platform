import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import fsp from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { MAX_DAY_BYTES, Sesiones } from "../packages/server/src/sesiones.ts";

// Model the day's length and last byte without allocating the whole file near the cap.
function disk(t: TestContext) {
  const file = { size: 0, last: 0x0a, text: "", reads: [] as number[] };
  t.mock.method(fsp, "mkdir", async () => {});
  t.mock.method(fsp, "readdir", async () => []);
  t.mock.method(fsp, "open", async () => {
    if (!file.size) throw Object.assign(new Error("missing"), { code: "ENOENT" });
    return {
      stat: async () => ({ size: file.size }), close: async () => {}, sync: async () => {}, // the folder is fsynced too
      read: async (out: Buffer, offset: number, length: number, pos: number) => {
        file.reads.push(length); assert.equal(pos, file.size - 1);
        out[offset] = file.last; return { bytesRead: 1 };
      },
    };
  });
  t.mock.method(fsp, "appendFile", async (_path: string, text: string) => {
    const bytes = Buffer.from(text);
    file.size += bytes.length; file.last = bytes[bytes.length - 1]; file.text = text;
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  return file;
}

const writer = () => new Sesiones({ dir: "memory", now: () => Date.parse("2000-01-01T00:00:00Z") });
async function entry(s: Sesiones, entity: number, clase = "pruébá") {
  s.abrir(entity);
  assert.ok(s.informe(entity, { k: "entrada", clase }));
  await s.vaciar();
  assert.equal(s.stats.fallosDeEscritura, 0);
}

test("day limit: count UTF-8 bytes, not string length", async (t) => {
  const file = disk(t), s = writer();
  await entry(s, 1);
  assert.ok(file.size > file.text.length);
  assert.equal(s["bytesHoy"], file.size);
});

test("day limit: a new writer includes bytes already written today", async (t) => {
  const file = disk(t), b = writer();
  await entry(writer(), 1, "prueba");
  await entry(b, 2, "prueba");
  assert.deepEqual(file.reads, [1]);
  assert.equal(b["bytesHoy"], file.size);
});

test("day limit: reject an accented line that would fit only in characters", async (t) => {
  const file = disk(t), s = writer();
  await entry(s, 1);
  const before = MAX_DAY_BYTES - file.text.length;
  file.size = s["bytesHoy"] = before;
  await entry(s, 2);
  assert.equal(file.size, before);
  assert.equal(s.stats.lineas, 1);
});

test("day limit: include a missing separator at restart and accept an exact fit", async (t) => {
  const file = disk(t);
  await entry(writer(), 1);
  file.size = MAX_DAY_BYTES - file.size - 1; file.last = 0x7d;
  const s = writer();
  await entry(s, 2);
  assert.equal(file.text[0], "\n");
  assert.equal(file.size, MAX_DAY_BYTES);
  assert.equal(s["bytesHoy"], file.size);
  await entry(writer(), 3);
  assert.equal(file.size, MAX_DAY_BYTES);
});
