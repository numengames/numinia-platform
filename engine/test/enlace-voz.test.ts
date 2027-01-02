// A link visit has an entity at spawn but is neither a voice listener nor a bubble member.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { FUNCIONES_DE_ENLACE, VOZ_MULAW } from "../packages/net/src/index.ts";
import { crearBurbujas } from "../features/burbujas/server.ts";

function world(mode: "aislada" | "abierta" | "stage" = "aislada") {
  const inst = new Instance({ seed: 42, capacity: 8, k: 8, snapshotEvery: 1, aparicion: { x: 0, z: 0, radio: 1 },
    escenario: () => mode === "stage", puede: (_, action) => action === "dirigir",
    features: mode === "stage" ? [] : [crearBurbujas({ burbujas: [{ id: "b1", etiqueta: "Test", x: 0, y: 0, z: 0, radio: 5, modo: mode }] })] });
  const page = (owner: number, link = false) => {
    const t = inst.join(owner, undefined, link ? FUNCIONES_DE_ENLACE : undefined), s = new ClientSession(t);
    const heard: { speaker: number; stage: boolean }[] = [];
    s.onVoice = (v) => heard.push({ speaker: v.entidad, stage: v.escenario });
    const notices = () => s.features.log.filter((e) => e.feature === "burbujas" && e.event === "dentro").map((e) => e.msg.burbuja);
    return { t, s, heard, notices };
  };
  const tick = (...pages: ReturnType<typeof page>[]) => {
    for (const p of pages) p.t.flush();
    inst.tick();
    for (const p of pages) p.t.flush();
  };
  return { inst, page, tick };
}

for (const mode of ["aislada", "abierta", "stage"] as const) {
  test(`link visit: only the regular listener receives voice (${mode})`, () => {
    const { inst, page, tick } = world(mode);
    const speaker = page(1), visit = page(2, true), listener = page(3);
    tick(speaker, visit, listener);
    assert.deepEqual(inst.visitasDeEnlace(), [visit.s.entity]);
    if (mode !== "stage") assert.deepEqual([speaker.notices(), listener.notices()], [["b1"], ["b1"]]);
    assert.ok(speaker.s.sendVoice(VOZ_MULAW, new Uint8Array(160).fill(0x55)));
    tick(speaker, visit, listener);
    assert.deepEqual(listener.heard, [{ speaker: speaker.s.entity, stage: mode === "stage" }]);
    assert.deepEqual({ sent: inst.vozStats.enviadas, atVisit: visit.heard.length }, { sent: 1, atVisit: 0 });
    assert.equal(inst.vozStats.burbuja, 0, "a visit is not a listener rejected by a private bubble");
  });
}

for (const link of [true, false]) {
  test(`bubble: a player replacing a ${link ? "link visit" : "regular player"} gets one entry notice`, () => {
    const { inst, page, tick } = world();
    const first = page(1, link);
    tick(first);
    const id = first.s.entity, key = `burbujas:p:${id}`;
    const before = new Map(inst.features.allState()).has(key);
    inst.disconnect(id);
    const after = new Map(inst.features.allState()).has(key);
    const next = page(2);
    tick(next);
    assert.equal(next.s.entity, id);
    assert.deepEqual({ before, after, notices: next.notices() }, { before: !link, after: false, notices: ["b1"] });
    assert.equal(new Map(inst.features.allState()).get(key)?.burbuja, "b1");
  });
}

test("bubble: switching back on includes each player once, not the visit reusing a player's id", () => {
  const { inst, page, tick } = world();
  const a = page(1), leaving = page(2), b = page(3);
  tick(a, leaving, b);
  assert.ok(a.s.features.send("burbujas", "encender", { activa: false }).ok);
  tick(a, leaving, b);
  inst.disconnect(leaving.s.entity);
  const visit = page(4, true);
  tick(a, b, visit);
  assert.equal(visit.s.entity, leaving.s.entity);
  assert.ok(a.s.features.send("burbujas", "encender", { activa: true }).ok);
  tick(a, b, visit);
  assert.deepEqual(a.notices(), ["b1", "b1"]);
  assert.deepEqual(b.notices(), ["b1", "b1"]);
  const members = [...inst.features.allState()].map(([key]) => key).filter((key) => key.startsWith("burbujas:p:"));
  assert.deepEqual(members, [`burbujas:p:${a.s.entity}`, `burbujas:p:${b.s.entity}`]);
});
