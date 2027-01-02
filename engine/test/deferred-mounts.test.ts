// Pieces mounted after the first frame: one failed download must not lose them for the rest of the page, and a retry
// must never repeat a mount (a second mount would add its listeners twice).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { montarHuecosPuerta } from "../apps/plaza/cerca-puerta.ts";
import { primerCuadroDado } from "../apps/plaza/primer-cuadro.ts";

const turn = () => new Promise((r) => setTimeout(r, 20));
const micro = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

test("the picture holes recover from a failed download and mount once", async () => {
  let asked = 0;
  const g = globalThis as unknown as { holeMounts?: number };
  g.holeMounts = 0;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "./huecos.ts" && ++asked === 1) throw new Error("offline");
      return next(specifier, context);
    },
    load(url, context, next) {
      if (!url.endsWith("/apps/plaza/huecos.ts")) return next(url, context);
      return { format: "module", shortCircuit: true, source: "export const montarHuecos = () => { globalThis.holeMounts++; return { abrir: () => ({ ok: true }), pinchar: () => true, llenable: () => true, cerca: () => [] }; };" };
    },
  });
  try {
    const holes = montarHuecosPuerta({ constructor: { huecos: () => [{ id: "h" }] } } as never);
    primerCuadroDado(); await turn();
    assert.equal(asked, 1);
    assert.equal(holes.abrir("h").ok, false); // the press asks for the chunk again
    await turn();
    holes.abrir("h"); holes.pinchar("h"); await turn();
    assert.deepEqual(holes.abrir("h"), { ok: true });
    assert.equal(g.holeMounts, 1);
    assert.equal(asked, 2);
  } finally { hooks.deregister(); }
});

test("only the download is retried, on a delay, and the mount runs once", async () => {
  const { mountWhenLoaded } = await import("../apps/plaza/bounded-load.ts") as unknown as { mountWhenLoaded(n: string, l: () => Promise<number>, m: (v: number) => void): () => boolean };
  mock.timers.enable({ apis: ["setTimeout"] });
  const warn = mock.method(console, "warn", () => {});
  try {
    let loads = 0, mounts = 0;
    const ask = mountWhenLoaded("ok", async () => { if (++loads < 3) throw new Error("offline"); return 1; }, () => { mounts++; });
    await micro(); assert.equal(loads, 1);
    mock.timers.tick(2_000); await micro(); assert.equal(loads, 2);
    mock.timers.tick(8_000); await micro();
    ask(); ask(); await micro();
    assert.deepEqual([loads, mounts], [3, 1]);

    let downs = 0;
    const gone = mountWhenLoaded("down", async () => { downs++; throw new Error("offline"); }, () => assert.fail("mounted"));
    await micro(); mock.timers.tick(2_000); await micro(); mock.timers.tick(8_000); await micro(); mock.timers.tick(60_000); await micro();
    assert.equal(gone(), false);
    assert.equal(downs, 3);

    let broken = 0;
    const again = mountWhenLoaded("broken", async () => 1, () => { broken++; throw new Error("mount"); });
    await micro(); mock.timers.tick(60_000); again(); await micro();
    assert.equal(broken, 1);
  } finally { mock.timers.reset(); warn.mock.restore(); }
});

test("no download after the first frame in main.ts is a single attempt", () => {
  const lines = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8").split("\n");
  const once = lines.filter((l) => l.includes("alPrimerCuadro(") && l.includes("import(") && !l.includes("mountWhenLoaded(")).map((l) => l.slice(0, 90));
  assert.deepEqual(once, []);
});
