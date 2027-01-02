// Crawl input: held key, menu latch, release on loss of control.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BTN_REPTAR } from "../packages/sim/src/index.ts";
import { crearReptar } from "../apps/plaza/reptar.ts";
import { crearTeclas } from "../apps/plaza/teclas.ts";
import { crearControlEntrada } from "../apps/plaza/control-entrada.ts";

const rig = () => {
  const s = { puede: true, volando: false, tecla: false, dicho: [] as string[] };
  return { s, r: crearReptar({ puede: () => s.puede, volando: () => s.volando, tecla: () => s.tecla, decir: (t) => s.dicho.push(t) }) };
};

test("the crawl key is Y, rebindable and takes no other action's key", () => {
  const t = crearTeclas();
  assert.equal(t.principal("reptar"), "KeyY");
  assert.deepEqual(t.choques(), []);
  assert.equal(t.asignar("reptar", "KeyT").ok, false);
  assert.equal(t.asignar("reptar", "KeyZ").ok, true);
  assert.equal(t.sujeta(new Set(["KeyZ"]), "reptar"), true);
  assert.equal(t.sujeta(new Set(["KeyY"]), "reptar"), false);
});

test("an older custom Y binding survives alongside other preferences", () => {
  let saved = "";
  const store = { leer: () => saved, escribir: (_k: string, value: string) => { saved = value; } };
  const old = crearTeclas(store);
  assert.ok(old.asignar("saltar", "KeyZ").ok);
  const data = JSON.parse(saved);
  data.suyas.mapa = "KeyY";
  saved = JSON.stringify(data);
  const t = crearTeclas(store);
  assert.equal(t.principal("mapa"), "KeyY");
  assert.equal(t.principal("saltar"), "KeyZ");
  assert.equal(t.principal("reptar"), "");
  assert.deepEqual(t.choques(), []);
  t.limpiar("mapa");
  assert.equal(t.principal("reptar"), "KeyY");
});

test("the held key sends the bit only while held; the menu entry latches it", () => {
  const { s, r } = rig();
  assert.equal(r.botones(), 0);
  s.tecla = true; assert.equal(r.botones(), BTN_REPTAR);
  s.tecla = false; assert.equal(r.botones(), 0);
  r.alternar(); assert.equal(r.botones(), BTN_REPTAR); assert.equal(r.botones(), BTN_REPTAR);
  assert.equal(r.etiqueta(), "Stop crawling");
  r.alternar(); assert.equal(r.botones(), 0);
  assert.equal(s.dicho.length, 2);
});

test("loss of control and flight drop the latch, and it cannot be set meanwhile", () => {
  const { s, r } = rig();
  r.alternar(); r.soltar(); assert.equal(r.botones(), 0);
  r.alternar(); s.volando = true; assert.equal(r.botones(), 0); r.alternar(); assert.equal(r.activo(), false);
  s.volando = false; assert.equal(r.botones(), 0);
  s.puede = false; r.alternar(); assert.equal(r.activo(), false);
});

test("a closed control gate releases the held key until it is pressed again", () => {
  let cerrada = false;
  let r: ReturnType<typeof crearReptar> | null = null;
  const control = crearControlEntrada({ cerrada: () => cerrada, descartar: () => r?.soltar(), elegir: (fin) => fin() });
  r = crearReptar({ puede: control.puede, volando: () => false, tecla: () => control.keys.has("KeyY"), decir: () => {} });
  control.destapar(); control.dibujar();
  control.keys.pulsar({ code: "KeyY", repeat: false }); r.alternar();
  assert.equal(r.botones(), BTN_REPTAR);
  cerrada = true; control.revisar(); cerrada = false; control.revisar();
  assert.equal(r.botones(), 0);
});

test("the page feeds the bit before the headset returns, and both menus get the entry", () => {
  const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  assert.ok(main.indexOf("b |= reptar.botones()") < main.indexOf("if (view.vr.active) { if (mandoSostenido"));
  assert.match(main, /saltar: pedirSalto, reptar,/);
  assert.match(main, /ciudadUrl: ciudad\.url, reptar,/);
});
