// MIS2: a person who offers a quest is offered once per approach (apps/plaza/acercamientos.ts + the page piece interactuar.ts).
// Standing in a giver's reach must not offer its quest over and over: once its conversation has opened, the giver is quiet (no «E: …»
// prompt, no ring, not picked by a trigger pulled at nothing) until the player has been out of its reach for REARMA_MS in a row, or asks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearAcercamientos, REARMA_MS } from "../apps/plaza/acercamientos.ts";
import { montarInteraccion } from "../apps/plaza/interactuar.ts";
import { crearTeclado } from "../apps/plaza/teclado.ts";

test("MIS2 acercamientos: quiet until out of reach for REARMA_MS in a row; the edge of the radius never re-arms", () => {
  const A = crearAcercamientos();
  assert.equal(A.callada("pnj:alma"), false, "nobody is quiet before an offer was made");
  A.callar("pnj:alma", 0);
  assert.equal(A.callada("pnj:alma"), true);
  A.ver(["pnj:alma"], 200); A.ver(["pnj:alma"], 400);
  assert.equal(A.callada("pnj:alma"), true, "still in reach: quiet");
  A.ver([], 600); A.ver([], 1500);                       // out for 1.1 s
  assert.equal(A.callada("pnj:alma"), true, "out for less than REARMA_MS: still quiet");
  A.ver(["pnj:alma"], 1700);                             // stepped back in on the edge: the count starts again
  A.ver([], 2000); A.ver([], 1700 + REARMA_MS - 1);
  assert.equal(A.callada("pnj:alma"), true, "an in-and-out on the edge never re-arms");
  A.ver([], 1700 + REARMA_MS);
  assert.equal(A.callada("pnj:alma"), false, "out for REARMA_MS in a row: offered again");
  assert.equal(A.cuantas(), 0);
});

test("MIS2 acercamientos: each person has its own approach", () => {
  const A = crearAcercamientos();
  A.callar("pnj:alma", 0); A.callar("pnj:bruno", 0);
  A.ver(["pnj:bruno"], 1000); A.ver(["pnj:bruno"], 2000);
  assert.equal(A.callada("pnj:alma"), false, "Alma was left behind long ago");
  assert.equal(A.callada("pnj:bruno"), true, "Bruno is still here");
});

// ---- the page piece with a stub DOM ---------------------------------------------------------------------------------------------
type Quien = { key: string; x: number; z: number; r: number };
function montar(gente: Quien[], yo: { x: number; z: number }, reloj: { t: number }) {
  const g = globalThis as Record<string, unknown>, viejo = { document: g.document, addEventListener: g.addEventListener, setInterval: g.setInterval };
  const tics: (() => void)[] = [], teclas: ((e: unknown) => void)[] = [], usos: string[] = [];
  g.document = { createElement: () => ({ hidden: false, textContent: "", setAttribute() {}, className: "" }), getElementById: () => null };
  g.addEventListener = (tipo: string, f: (e: unknown) => void) => { if (tipo === "keydown") teclas.push(f); };
  g.setInterval = (f: () => void) => { tics.push(f); return 0; };
  const boton = { hidden: true, children: [] as unknown[], replaceChildren(...c: unknown[]) { this.children = c; }, setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {} }, style: { setProperty() {}, removeProperty() {} } };
  const dentro = (c: Quien) => Math.hypot(c.x - yo.x, c.z - yo.z) <= c.r;
  const i = montarInteraccion({
    session: {
      entity: 1, selfPosition: () => ({ x: yo.x, y: 0, z: yo.z }),
      features: {
        reachable: () => gente.filter(dentro).map((c) => ({ feature: "pnj", key: c.key, intent: "hablar", prompt: `hablar con ${c.key}`, name: c.key, distance: Math.hypot(c.x - yo.x, c.z - yo.z), role: "persona", at: { x: c.x, z: c.z } })),
        use: (f: string, k: string) => { usos.push(`${f}:${k}`); return { ok: true as const }; },
      },
    },
    view: { renderer: { domElement: { addEventListener() {} } as unknown as HTMLElement }, cam: { yaw: () => 0 } },
    boton: boton as unknown as HTMLButtonElement, ofrece: () => true, ocupado: () => false, reloj: () => reloj.t, teclado: crearTeclado(),
  });
  const restaurar = () => { g.document = viejo.document; g.addEventListener = viejo.addEventListener; g.setInterval = viejo.setInterval; };
  const pulsaE = () => { const e = { code: "KeyE", key: "e", repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null, preventDefault() {} }; for (const f of teclas) f(e); };
  return { i, boton, usos, restaurar, pulsaE, mirar: () => tics.forEach((f) => f()) };
}
const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

test("MIS2 page: after the offer was made the prompt does not come back while you stay; E still asks; out and back it is offered again", async () => {
  const yo = { x: 0, z: 0 }, reloj = { t: 0 };
  const W = montar([{ key: "alma", x: 0, z: -1, r: 3 }], yo, reloj);
  W.i.mirar(); await esperar(40); // the first look fetches the gaze code
  try {
    W.i.mirar();
    assert.equal(W.i.actual()?.key, "alma", "on approach the offer shows");
    assert.equal(W.boton.hidden, false);
    for (let n = 1; n <= 20; n++) { reloj.t += 3000; W.i.mirar(); }
    assert.equal(W.i.actual()?.key, "alma", "standing still for a minute changes nothing (it never opens by itself)");
    assert.equal(W.usos.length, 0, "and nothing was asked of the server");

    W.i.callar("pnj", "alma"); // the conversation opened (what main.ts does on the `dialogo` event)
    reloj.t += 200; W.i.mirar();
    assert.equal(W.i.actual(), null, "quiet: no prompt");
    assert.equal(W.boton.hidden, true);
    for (let n = 1; n <= 20; n++) { reloj.t += 3000; W.i.mirar(); }
    assert.equal(W.boton.hidden, true, "still quiet a minute later, standing in its reach");
    W.i.mantener.empezar();
    assert.equal(W.usos.length, 0, "a trigger pulled at nothing (headset) does not pick a quiet giver");

    W.pulsaE(); // asking by hand
    assert.deepEqual(W.usos, ["pnj:alma"], "E still talks to the quiet giver in reach");
    assert.equal(W.i.pedir().ok, true, "and so does the verb `pedir()`");
    assert.deepEqual(W.usos, ["pnj:alma", "pnj:alma"]);

    yo.z = 10; reloj.t += 200; W.i.mirar();            // walk out of its radius
    reloj.t += REARMA_MS + 100; W.i.mirar();
    yo.z = 0; reloj.t += 200; W.i.mirar();             // and back
    assert.equal(W.i.actual()?.key, "alma", "after leaving and coming back it is offered again");
    assert.equal(W.boton.hidden, false);
  } finally { W.restaurar(); }
});

test("MIS2 page: standing on the edge of the radius does not re-arm; another giver is not made quiet by this one", async () => {
  const yo = { x: 0, z: 0 }, reloj = { t: 0 };
  const W = montar([{ key: "alma", x: 0, z: -2, r: 2.1 }, { key: "bruno", x: 3, z: 0, r: 1 }], yo, reloj);
  W.i.mirar(); await esperar(40);
  try {
    W.i.mirar();
    assert.equal(W.i.actual()?.key, "alma");
    W.i.callar("pnj", "alma"); reloj.t += 200; W.i.mirar();
    assert.equal(W.i.actual(), null, "Alma is quiet; Bruno is out of reach");
    for (let n = 0; n < 10; n++) { yo.z = n % 2 ? 0 : 0.3; reloj.t += 300; W.i.mirar(); } // 2.0 m ↔ 2.3 m from her: in and out on the edge
    assert.equal(W.i.actual(), null, "an in-and-out on the edge is not a new approach");
    yo.x = 3; yo.z = 0; reloj.t += 200; W.i.mirar();
    assert.equal(W.i.actual()?.key, "bruno", "a giver whose offer was not made yet is offered, whoever is quiet");
  } finally { W.restaurar(); }
});

test("MIS2 page: things that are not people keep offering as before (quiet is for the people who give quests)", async () => {
  const yo = { x: 0, z: 0 }, reloj = { t: 0 };
  const W = montar([{ key: "alma", x: 0, z: -1, r: 3 }], yo, reloj);
  W.i.mirar(); await esperar(40);
  try {
    W.i.callar("misiones", "caja"); // not a person: ignored
    W.i.mirar();
    assert.equal(W.i.actual()?.key, "alma");
  } finally { W.restaurar(); }
});
