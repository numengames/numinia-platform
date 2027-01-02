import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { montarSoltar } from "../apps/plaza/soltar.ts";

test("picker and XR work before local upload code loads; queued files keep their order", async (t) => {
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (specifier === "./upload-local.ts") loads++;
    return next(specifier, context);
  } });
  let loads = 0, clicks = 0;
  const nodes: Record<string, unknown>[] = [];
  const g = globalThis as unknown as Record<string, unknown>;
  const previous = { document: g.document, addEventListener: g.addEventListener, fetch: g.fetch };
  t.after(() => { hooks.deregister(); Object.assign(g, previous); });
  g.document = {
    head: { appendChild() {} }, body: { append() {} },
    createElement() {
      const node = { append() {}, addEventListener() {}, click() { clicks++; }, classList: { toggle() {} },
        setAttribute(this: Record<string, unknown>, key: string, value: string) { this[key] = value; } };
      nodes.push(node);
      return node;
    },
  };
  g.addEventListener = () => {};
  g.fetch = async () => new Response(null, { status: 200 });
  const log: { feature: string; event: string; msg: Record<string, unknown> }[] = [];
  const features = { log, stats: { events: 0 }, send(feature: string, accion: string, msg: Record<string, unknown>) {
    log.push({ feature, event: "hecho", msg: { ...msg, accion } });
    features.stats.events++;
    return { ok: true as const };
  } };
  const drop = montarSoltar({ session: { entity: 1, features, selfPosition: () => ({ x: 0, z: 0 }) },
    view: { sueloBajo: () => null }, puede: () => true, origen: "", billete: () => "test" });
  t.after(() => drop.decir(""));
  drop.elegir();
  assert.equal(clicks, 1);
  assert.equal(nodes.find(n => n.id === "subida-estado")?.role, "status");
  assert.equal((await drop.rellenarYa("frame", "0".repeat(64), "png", "existing")).ok, true);
  assert.equal(loads, 0);
  const image = (name: string) => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...new Uint8Array(64)])], name);
  await Promise.all([drop.subir([image("first.png")], null), drop.subir([image("second.png")], null)]);
  assert.equal(loads, 1);
  assert.deepEqual(log.slice(1).map(({ msg }) => [msg.nombre, msg.op]), [["first", 1], ["second", 2]]);
});
