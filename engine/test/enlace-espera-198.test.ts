// A deferred download with a deadline must stay free of side effects: the darts link is built once, and the results
// panel neither opens after it was closed nor stays silent when its piece does not arrive.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadThenCreate, panelOnDemand } from "../apps/plaza/enlace-espera.ts";

const turn = async (): Promise<void> => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
function deferred<T>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
async function clocked(run: () => Promise<void>): Promise<void> {
  mock.timers.enable({ apis: ["setTimeout"] });
  try { await run(); } finally { mock.timers.reset(); }
}

test("a download arriving after the deadline builds nothing; the retry builds one link and keeps it", () => clocked(async () => {
  const first = deferred<string>(), made: string[] = [];
  let calls = 0;
  const link = loadThenCreate(() => (++calls === 1 ? first.promise : Promise.resolve("second")), (m) => { made.push(m); return { m }; });
  const lost = assert.rejects(link.get(), /timed out/);
  mock.timers.tick(30_000);
  await lost;
  const a = link.get(), b = link.get();
  first.resolve("late");
  await turn();
  assert.equal(await a, await b);
  assert.equal(await link.get(), await a);
  assert.deepEqual(made, ["second"]);
}));

test("a failed construction is forgotten, and spent downloads are reported", async () => {
  let builds = 0;
  const link = loadThenCreate(async () => 1, () => { if (++builds === 1) throw new Error("create"); return builds; });
  await assert.rejects(link.get(), /create/);
  assert.equal(await link.get(), 2);
  const broken = loadThenCreate(async () => { throw new Error("network"); }, () => 1);
  for (let i = 0; i < 3; i++) await assert.rejects(broken.get(), /network/);
  assert.equal(broken.exhausted(), true);
});

type Panel = { abrir(): void; cerrar(): void };
function rig(load: () => Promise<number>) {
  const log: string[] = [], told: boolean[] = [];
  const panel = panelOnDemand(load, (): Panel => { log.push("create"); return { abrir: () => log.push("open"), cerrar: () => log.push("close") }; }, (reload) => told.push(reload));
  return { panel, log, told };
}

test("presses while downloading share one request and only the last one acts", async () => {
  const d = deferred<number>(), asked: string[] = [];
  let calls = 0;
  const { panel, log } = rig(() => { calls++; return d.promise; });
  panel.ask(() => asked.push("open"));
  panel.ask(() => asked.push("download"));
  d.resolve(1);
  await turn();
  assert.deepEqual([calls, asked, log], [1, ["download"], ["create"]]);
  panel.ask((p) => p.abrir());
  assert.deepEqual(log, ["create", "open"]);
});

test("closed or no longer wanted while downloading: nothing is built or opened", async () => {
  for (const close of [true, false]) {
    const d = deferred<number>();
    const { panel, log, told } = rig(() => d.promise);
    let wanted = true;
    panel.ask((p) => p.abrir(), () => wanted);
    if (close) panel.close(); else wanted = false;
    d.resolve(1);
    await turn();
    assert.deepEqual([log, told], [[], []]);
  }
});

test("a timeout tells to retry, the last attempt tells to reload, and late arrivals stay ignored", () => clocked(async () => {
  const hung = deferred<number>();
  const { panel, log, told } = rig(() => hung.promise);
  for (let i = 0; i < 3; i++) {
    panel.ask((p) => p.abrir());
    mock.timers.tick(30_000);
    await turn();
  }
  hung.resolve(1);
  await turn();
  assert.deepEqual([told, log], [[false, false, true], []]);
}));

test("main.ts only downloads inside the deadline and closes the results panel through the helper", () => {
  const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  assert.match(main, /loadThenCreate\(\(\) => import\("\.\/dardos-enlace\.ts"\), \(m\) => m\.crearEnlaceDardos\(/);
  assert.match(main, /panelOnDemand\(\(\) => import\("\.\/informe-director\.ts"\)/);
  assert.match(main, /else informeGrupo\.close\(\);/);
});
