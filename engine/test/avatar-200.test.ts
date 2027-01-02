// The «ask me to choose again» button of the wardrobe: a blocked or failing device store never breaks it, and its
// late download is retried instead of ending in an unhandled rejection. No browser: a few stand-ins for the DOM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarOtraVez } from "../apps/plaza/elegir-avatar-otra.ts";
import { claveDe } from "../apps/plaza/elegir-avatar-clave.ts";

type Button = { hidden: boolean; click(): void };

function page(storage: PropertyDescriptor) {
  const added: Button[] = [], said: string[] = [];
  const globals = globalThis as unknown as Record<string, unknown>;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, ...storage });
  globals.MutationObserver = class { observe(): void {} };
  globals.document = { createElement: () => {
    let onClick = (): void => {};
    return { hidden: false, append() {}, addEventListener: (_: string, f: () => void) => { onClick = f; }, click: () => onClick() };
  } };
  const body = { insertBefore: (b: Button) => { added.push(b); }, querySelector: () => null };
  const options = { dlg: {} as HTMLDialogElement, cuerpo: body as unknown as HTMLElement, decir: (_: string, kind?: string) => { said.push(kind ?? "info"); }, mundo: "Plaza" };
  return { added, said, options };
}
const store = (remove?: () => void) => {
  const data = new Map([[claveDe("Plaza"), "casa:1"]]);
  return { data, value: { getItem: (k: string) => data.get(k) ?? null, setItem: () => {}, removeItem: remove ?? ((k: string) => { data.delete(k); }) } };
};
const tick = () => new Promise<void>((r) => setImmediate(r));

test("a browser that refuses localStorage does not make the mount throw; the button stays hidden", () => {
  const p = page({ get: () => { throw new Error("SecurityError"); } });
  assert.doesNotThrow(() => montarOtraVez(p.options));
  assert.equal(p.added[0].hidden, true);
});

test("forgetting the choice hides the button and says it is done", () => {
  const s = store(), p = page({ value: s.value });
  montarOtraVez(p.options);
  assert.equal(p.added[0].hidden, false);
  p.added[0].click();
  assert.equal(p.added[0].hidden, true);
  assert.deepEqual(p.said, ["ok"]);
});

test("a store that cannot forget says so, and the button stays to try again", () => {
  let broken = true;
  const s = store(() => { if (broken) throw new Error("denied"); s.data.clear(); }), p = page({ value: s.value });
  montarOtraVez(p.options);
  p.added[0].click();
  assert.deepEqual(p.said, ["error"]);
  assert.equal(p.added[0].hidden, false);
  broken = false;
  p.added[0].click();
  assert.deepEqual(p.said, ["error", "ok"]);
  assert.equal(p.added[0].hidden, true);
});

test("a failed download is retried and mounted once, with no unhandled rejection", async (t) => {
  const { cargarOtraVez } = await import("../apps/plaza/elegir-avatar-otra-carga.ts");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(console, "warn", () => {});
  const s = store(), p = page({ value: s.value });
  let asks = 0;
  cargarOtraVez(p.options, async () => { if (++asks === 1) throw new Error("offline"); return { montarOtraVez }; });
  await tick();
  assert.equal(p.added.length, 0);
  t.mock.timers.tick(2_000);
  await tick();
  assert.equal(asks, 2);
  assert.equal(p.added.length, 1);
});

test("three failed downloads end quietly: no more asks and no button", async (t) => {
  const { cargarOtraVez } = await import("../apps/plaza/elegir-avatar-otra-carga.ts");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(console, "warn", () => {});
  const p = page({ value: store().value });
  let asks = 0;
  cargarOtraVez(p.options, async () => { asks++; throw new Error("offline"); });
  for (const wait of [0, 2_000, 8_000, 60_000]) { t.mock.timers.tick(wait); await tick(); }
  assert.equal(asks, 3);
  assert.equal(p.added.length, 0);
});
