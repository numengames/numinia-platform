// mundo-windows: the path an installed copy takes, end to end, with real processes and nothing POSIX-only, so it runs
// on Windows too (`node --test test/mundo-windows.test.ts`): a new world is born in an empty folder, a world zip is
// uploaded to the running server, the server leaves, comes back and serves that world. Two bugs only Windows showed
// (folder fsync, paths split on «/») live on this path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ADMIN, arrancar, carpeta, COMPAT, entrar, hasta } from "./mundo-arranque.ts";

test("a new world is born, takes an uploaded world zip and serves it after the restart", { timeout: 120_000 }, async () => {
  const mundo = join(carpeta("win-"), "a world with spaces");
  const zip = readdirSync(COMPAT).filter((f) => f.endsWith(".zip")).sort().at(-1)!;

  const nuevo = await arrancar(mundo);
  try {
    assert.ok(existsSync(join(mundo, "aventura", "misiones")), `the new world was not seeded:\n${nuevo.log()}`);
    const r = await fetch(`${nuevo.url}/mundo/zip`, { method: "PUT", headers: { authorization: `Bearer ${ADMIN}` }, body: new Uint8Array(readFileSync(join(COMPAT, zip))) });
    const texto = await r.text();
    assert.equal(r.status, 200, `upload: ${texto}\n${nuevo.log()}`);
    assert.equal(await nuevo.salida, 75, `the server leaves to be started again:\n${nuevo.log()}`);
  } finally { await nuevo.parar(); }

  const srv = await arrancar(mundo);
  try {
    assert.equal(((await (await fetch(`${srv.url}/health`)).json()) as { ok: boolean }).ok, true);
    const v = await entrar(srv.url);
    try {
      await hasta(() => [...v.state("objetos").values()].some((c) => ((c as { value?: { nombre?: string } }).value ?? (c as { nombre?: string })).nombre === "Old lamp post"), () => `the uploaded world is not served:\n${srv.log()}`);
    } finally { v.close(); }
  } finally { await srv.parar(); }
});
