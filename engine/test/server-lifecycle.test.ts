import assert from "node:assert/strict";
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { FileStorage } from "../packages/server/src/datos.ts";
import { exportarMundo } from "../packages/server/src/mundo-zip.ts";
import { startServer } from "../packages/server/src/server.ts";
import { lockWorld } from "../packages/server/src/world-lock.ts";

for (const first of ["close", "swap"]) {
  test(`${first} first: concurrent close joins replacement and saves only the outgoing world`, { timeout: 10000 }, async (t) => {
    const root = mkdtempSync(join(tmpdir(), "lifecycle-"));
    const data = join(root, "datos"), incoming = join(root, "incoming"), zip = join(root, "incoming.zip");
    mkdirSync(data); mkdirSync(incoming);
    const marker = JSON.stringify({ marker: "replacement" });
    writeFileSync(join(incoming, "objetos.json"), marker);
    const stream = createWriteStream(zip);
    await exportarMundo(stream, { datos: incoming, subidas: null, aventura: null, entorno: null }, { build: "test", commit: null, imagen: null });
    await new Promise<void>((done) => stream.end(done));

    const admin = "synthetic-upload-test-only", events: string[] = [];
    const server = await startServer({ host: "127.0.0.1", port: 0, mundo: root, datos: data, subidas: join(data, "activos"),
      admin, sampleMs: 60000, log: () => {}, reiniciar: () => events.push("restart") });
    const ready = Promise.withResolvers<void>(), resume = Promise.withResolvers<void>();
    t.after(async () => { resume.resolve(); await server.close(); });
    const positions = t.mock.method(server.inst, "guardarSitios");
    const flush = t.mock.method(server.datos!, "flush");
    server.datos!.record("probe", 1, { op: "k", key: "old", value: 1 });
    // Hold validation for close-first; hold the last step before renames for swap-first.
    if (first === "close") {
      const validate = FileStorage.prototype.prepararPorTramos;
      t.mock.method(FileStorage.prototype, "prepararPorTramos", async function (this: FileStorage, ...args: Parameters<typeof validate>) {
        ready.resolve(); await resume.promise;
        return validate.apply(this, args);
      });
    } else {
      const stop = server.optimizar.parar.bind(server.optimizar);
      t.mock.method(server.optimizar, "parar", async () => { ready.resolve(); await resume.promise; await stop(); });
    }
    const upload = fetch(`http://127.0.0.1:${server.port}/mundo/zip`, {
      method: "PUT", headers: { authorization: `Bearer ${admin}` }, body: readFileSync(zip),
    }).then(async (response) => { const body = await response.text(); assert.equal(response.status, 200, body); });
    await Promise.race([ready.promise, upload.then(() => ready.promise)]);
    const closing = server.close();
    assert.equal(server.close(), closing);
    void closing.then(() => events.push("closed"));
    await assert.rejects(lockWorld(root), /World in use/);
    assert.equal(server.guardado(), false);
    resume.resolve();
    await Promise.all([upload, closing]);
    assert.deepEqual(events, ["restart", "closed"]);
    assert.equal(server.guardado(), true);
    assert.equal(positions.mock.callCount(), 1);
    assert.equal(flush.mock.callCount(), 2, "one early and one final flush across both paths");
    const backups = readdirSync(root).filter((name) => name.startsWith("datos.antes-"));
    assert.equal(backups.length, 1);
    assert.equal(JSON.parse(readFileSync(join(root, backups[0], "probe.jsonl"), "utf8")).key, "old");
    assert.equal(existsSync(join(data, "probe.jsonl")), false);
    assert.equal(readFileSync(join(data, "objetos.json"), "utf8"), marker);
    const release = await lockWorld(root); release();
  });
}
