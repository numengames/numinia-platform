// Contextual interaction through the real interface: a click on the world, and the path of a server refusal.
import assert from "node:assert/strict";
import { test } from "node:test";
import { montarInteraccion } from "../apps/plaza/interactuar.ts";
import { alAnunciar, anunciarRechazo } from "../apps/plaza/paneles.ts";

test("click: actionable is used, look-only is told, decoration does nothing, sending is not success", () => {
  const g = globalThis as Record<string, unknown>, viejo = { document: g.document, addEventListener: g.addEventListener, setInterval: g.setInterval };
  g.document = { getElementById: () => null }; g.addEventListener = () => {}; g.setInterval = () => 0;
  try {
    const dicho: string[] = [], usados: string[] = [], lienzo = new Map<string, (e: unknown) => void>();
    let cosa = "", ofrece = true;
    montarInteraccion({
      session: { entity: 1, selfPosition: () => ({ x: 0, y: 0, z: 0 }), features: {
        reachable: () => [], stateOf: () => new Map([["9", { decorado: true }]]), interactive: (f) => f === "door", use: (f, k) => (usados.push(`${f}:${k}`), k === "bad" ? { ok: false, why: "no catalogue" } : { ok: true }),
        cards: () => [{ feature: "sign", key: "a", name: "Sign", description: "North gate." }, { feature: "door", key: "d", name: "Door" }, { feature: "objetos", key: "7", name: "Vase" }, { feature: "objetos", key: "9", name: "Trim" }] } },
      view: { renderer: { domElement: { addEventListener: (t: string, f: (e: unknown) => void) => lienzo.set(t, f) } as unknown as HTMLElement }, pickThing: () => cosa },
      boton: { addEventListener() {}, classList: { add() {}, remove() {} }, style: { setProperty() {}, removeProperty() {} } } as unknown as HTMLButtonElement,
      teclado: { escuchar: () => () => {} }, ofrece: () => ofrece, ocupado: () => false, decir: (t) => dicho.push(t), pinchar: (k) => k === "link",
    });
    const pinchar = (k: string) => { cosa = k; const e = { button: 0, clientX: 1, clientY: 1 }; lienzo.get("pointerdown")!(e); lienzo.get("pointerup")!(e); };
    pinchar("door:d");
    assert.deepEqual([usados, dicho], [["door:d"], []], "sent: nothing is claimed");
    pinchar("sign:a"); pinchar("7");
    assert.deepEqual(dicho.splice(0), ["Sign. North gate.", "Vase."]);
    pinchar("rock:1"); pinchar("8"); pinchar("9"); pinchar("link");
    assert.deepEqual(dicho, [], "no named card, or claimed by a page module: nothing is offered or told");
    pinchar("door:bad");
    assert.deepEqual(dicho.splice(0), ["no catalogue"]);
    ofrece = false; pinchar("door:d");
    assert.deepEqual(dicho, ["Door. There is nothing to do with it right now."]);
    assert.equal(usados.length, 2);
  } finally { Object.assign(g, viejo); }
});

test("a server refusal reaches the eyes' notices and the live region; quests and other events keep their path", () => {
  const g = globalThis as Record<string, unknown>, viejo = g.document;
  const lector: string[] = [], vista: string[] = [];
  g.document = { getElementById: () => ({ appendChild: (p: { textContent: string }) => lector.push(p.textContent), childElementCount: 0 }), createElement: () => ({ textContent: "" }) };
  try {
    alAnunciar((t) => vista.push(t));
    assert.equal(anunciarRechazo({ feature: "puertas", event: "rechazado" }, "too far"), true);
    assert.equal(anunciarRechazo({ feature: "misiones", event: "rechazado" }, "x"), false);
    assert.equal(anunciarRechazo({ feature: "puertas", event: "abierta" }, "y"), false);
    assert.deepEqual([vista, lector], [["too far"], ["too far"]]);
  } finally { g.document = viejo; }
});
