import assert from "node:assert/strict";
import { test } from "node:test";
import { montarInteraccion } from "../apps/plaza/interactuar.ts";
import { crearObservables, OBSERVAR_M } from "../apps/plaza/interactuar-observar.ts";

test("observables: named, placed, close, on the same floor and not decoration", () => {
  let version = 1, lecturas = 0;
  const carta = (key: string, x: number) => ({ feature: "sign", key, name: key, at: { x, z: 0 } });
  const de = crearObservables({
    get stateVersion() { return version; },
    cards: () => (lecturas++, [carta("far", OBSERVAR_M + 0.1), carta("near", 1), carta("trim", 0.5), carta("upstairs", 0.5), { feature: "sign", key: "nowhere", name: "nowhere" }]),
    stateOf: () => new Map<string, { decorado?: unknown; y?: unknown }>([["trim", { decorado: true }], ["upstairs", { y: 9 }]]),
  });
  const p = { x: 0, y: 0, z: 0 };
  assert.deepEqual(de(p).map((c) => c.key), ["near"]);
  de(p);
  assert.equal(lecturas, 1, "the cards are read again only when the shared state changes");
  version = 2; de(p);
  assert.equal(lecturas, 2);
});

test("key, prompt button and trigger path look without using, once, and leave taken keys alone", () => {
  const g = globalThis as Record<string, unknown>, viejo = { document: g.document, addEventListener: g.addEventListener, setInterval: g.setInterval };
  g.document = { getElementById: () => null, body: { classList: { contains: () => false } } }; g.addEventListener = () => {}; g.setInterval = () => 0;
  try {
    const dicho: string[] = [], usados: string[] = [], boton = new Map<string, (e: unknown) => void>();
    let pulsar!: (e: unknown) => void, cerca = true, ajeno = false, ahora = 0, alcance: unknown[] = [];
    const i = montarInteraccion({
      session: { entity: 1, selfPosition: () => ({ x: 0, y: 0, z: 0 }), features: {
        stateVersion: undefined, reachable: () => alcance as never, use: (f: string, k: string) => (usados.push(`${f}:${k}`), { ok: true as const }), interactive: () => false,
        cards: () => (cerca ? [{ feature: "sign", key: "a", name: "Sign", description: "North gate.", at: { x: 1, z: 0 } }] : []) } },
      view: { renderer: { domElement: { addEventListener() {} } as unknown as HTMLElement } },
      boton: { hidden: true, blur() {}, addEventListener: (t: string, f: (e: unknown) => void) => boton.set(t, f), classList: { add() {}, remove() {} }, style: { setProperty() {}, removeProperty() {} } } as unknown as HTMLButtonElement,
      teclado: { escuchar: (x: { pulsar?: (e: unknown) => void }) => { pulsar = x.pulsar!; return () => {}; } } as never,
      ofrece: () => true, ocupado: () => false, ajeno: () => ajeno, decir: (t) => dicho.push(t), reloj: () => ahora,
    });
    const tecla = (tomada = false) => { let frenada = tomada; pulsar({ code: "KeyE", key: "e", get defaultPrevented() { return frenada; }, preventDefault: () => { frenada = true; } }); return frenada; };

    assert.equal(tecla(), true);
    tecla(); boton.get("click")!({ detail: 0 });
    assert.deepEqual(dicho.splice(0), ["Sign. North gate."], "a double press says it once");
    ahora = 2000; boton.get("click")!({ detail: 0 });
    assert.deepEqual(dicho.splice(0), ["Sign. North gate."]);
    assert.equal(i.actual(), null, "a thing to look at is never something to use");
    assert.equal(i.observable()?.name, "Sign");

    ahora = 4000;
    assert.equal(tecla(true), true); ajeno = true;
    assert.equal(tecla(), false, "a line in the water or a throw keeps its key");
    assert.deepEqual(dicho, []);

    ajeno = false; cerca = false;
    assert.equal(tecla(), false, "nothing near: the key stays free");
    assert.equal(i.observarAlAlcance(), false);
    assert.deepEqual(dicho, [], "a trigger at nothing says nothing");
    assert.equal(i.observarAlAlcance(true), false);
    assert.equal(dicho.splice(0).length, 1, "a button that was asked answers in words");

    cerca = true; alcance = [{ feature: "door", key: "d", intent: "open", prompt: "open", name: "Door", distance: 1 }];
    i.mirar();
    assert.equal(i.observarAlAlcance(), false, "with something to use, use wins");
    assert.deepEqual(usados, []);
  } finally { Object.assign(g, viejo); }
});
