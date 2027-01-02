// The VR keyboard layout, its line controller and the written-answer page controller (apps/plaza/clave.ts), all with fakes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { disposicionTeclado, crearTeclado } from "../packages/render/src/menu-teclado.ts";
import { CONTENIDO, BOTON_MIN } from "../packages/render/src/menu-vr.ts";
import { formaDeResponder } from "../apps/plaza/clave-logica.ts";
import { montarClave } from "../apps/plaza/clave.ts";

test("keyboard layout: unique ids, every key inside the content area, at least BOTON_MIN tall, no overlaps", () => {
  const d = disposicionTeclado(), ids = d.teclas.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["mayus", "borrar", "espacio", "enviar", "cerrar", "k:ñ", "k:a", "k:0"]) assert.ok(ids.includes(id), id);
  for (const t of d.teclas) {
    assert.ok(t.rect.h >= BOTON_MIN && t.rect.w > 0, t.id);
    assert.ok(t.rect.x >= CONTENIDO.x && t.rect.x + t.rect.w <= CONTENIDO.x + CONTENIDO.w, `${t.id} x`);
  }
  for (let i = 0; i < d.teclas.length; i++) for (let j = i + 1; j < d.teclas.length; j++) {
    const a = d.teclas[i].rect, b = d.teclas[j].rect;
    assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${d.teclas[i].id} overlaps ${d.teclas[j].id}`);
  }
});

test("keyboard line: letters, one capital at a time, space rules, delete, byte limit, send and close", () => {
  const t = crearTeclado(5);
  assert.equal(t.pulsar("espacio"), null); assert.equal(t.texto, ""); // no leading space
  t.pulsar("mayus"); assert.equal(t.mayus, true); t.pulsar("k:a"); assert.equal(t.texto, "A"); assert.equal(t.mayus, false);
  t.pulsar("espacio"); t.pulsar("espacio"); assert.equal(t.texto, "A "); // no double space
  t.pulsar("k:b"); assert.equal(t.texto, "A b");
  t.pulsar("k:ñ"); // ñ is 2 bytes: 3 + 2 = 5 fits
  assert.equal(t.texto, "A bñ");
  t.pulsar("k:c"); assert.equal(t.texto, "A bñ"); // 6 bytes would not
  t.pulsar("borrar"); assert.equal(t.texto, "A b");
  assert.equal(t.pulsar("enviar"), "enviar"); assert.equal(t.pulsar("cerrar"), "cerrar");
  t.limpiar(); assert.equal(t.texto, "");
});

test("formaDeResponder: flat = html; headset keyboard = sistema; failure or none = teclado-vr", () => {
  assert.equal(formaDeResponder({ inmersivo: false, tecladoSistema: true }), "html");
  assert.equal(formaDeResponder({ inmersivo: true, tecladoSistema: true }), "sistema");
  assert.equal(formaDeResponder({ inmersivo: true, tecladoSistema: true }, true), "teclado-vr");
  assert.equal(formaDeResponder({ inmersivo: true, tecladoSistema: false }), "teclado-vr");
});

function montar(over: { inmersivo?: boolean; sistema?: boolean; enfocada?: boolean } = {}) {
  const log: string[] = [], enviadas: string[] = []; let oyente: ((q: string, id: string) => void) | null = null;
  const estado = { ultimoFallo: "wrong", ultimaEspera: 0, ultimoRechazo: "wait" };
  const esperas: (() => void)[] = []; const o = { inmersivo: over.inmersivo ?? true };
  const c = montarClave({
    clave: { pregunta: (id) => (id === "q1" ? "What is it?" : ""), responder: (_id, t) => { enviadas.push(t); return { ok: true }; }, alCambiar: (f) => { oyente = f; return () => {}; }, estado },
    caja: { mostrar: () => log.push("mostrar"), ocultar: () => log.push("ocultar"), nota: (t) => log.push(`nota:${t}`), enfocada: () => over.enfocada ?? false },
    inmersivo: () => o.inmersivo, tecladoSistema: () => over.sistema ?? false, idioma: () => "en",
    abrirPanelVR: () => log.push("panel"), esperar: (f) => { esperas.push(f); },
  });
  return { c, log, enviadas, esperas, o, emitir: (q: string, id: string) => oyente!(q, id) };
}

test("clave page: unknown question refused; flat screen uses the box and has no VR view", () => {
  const m = montar({ inmersivo: false });
  assert.equal(m.c.pedir("nope").ok, false);
  assert.equal(m.c.pedir("q1").ok, true);
  assert.equal(m.c.forma(), "html"); assert.equal(m.c.vistaVR(), null); assert.deepEqual(m.log, ["mostrar"]);
});

test("clave page: VR without a system keyboard opens the panel and the keyboard types, sends, shows a failure and closes", () => {
  const m = montar();
  m.c.pedir("q1");
  assert.equal(m.c.forma(), "teclado-vr"); assert.deepEqual(m.log, ["panel"]);
  const v = m.c.vistaVR()!; assert.equal(v.tipo, "teclado"); assert.equal(v.pregunta, "What is it?");
  v.pulsar("enviar"); assert.equal(m.enviadas.length, 0); assert.match(m.c.vistaVR()!.nota, /Write something/);
  m.c.vistaVR()!.pulsar("k:h"); m.c.vistaVR()!.pulsar("k:i");
  assert.equal(m.c.vistaVR()!.texto, "hi");
  m.c.vistaVR()!.pulsar("enviar"); assert.deepEqual(m.enviadas, ["hi"]);
  m.emitir("fallo", "q1"); assert.equal(m.c.vistaVR()!.texto, ""); assert.equal(m.c.vistaVR()!.nota, "wrong");
  m.emitir("acierto", "q1"); assert.equal(m.c.abierta(), null); assert.equal(m.c.vistaVR(), null);
});

test("clave page: the close key closes; leaving VR closes the keyboard", () => {
  const m = montar(); m.c.pedir("q1"); m.c.vistaVR()!.pulsar("cerrar"); assert.equal(m.c.abierta(), null);
  m.c.pedir("q1"); m.o.inmersivo = false; assert.equal(m.c.vistaVR(), null); assert.equal(m.c.abierta(), null);
});

test("clave page: system keyboard that does not take the focus falls back to the in-world keyboard", () => {
  const m = montar({ sistema: true, enfocada: false });
  m.c.pedir("q1"); assert.equal(m.c.forma(), "sistema"); assert.equal(m.c.vistaVR(), null);
  m.esperas[0](); assert.equal(m.c.forma(), "teclado-vr"); assert.ok(m.log.includes("panel")); assert.ok(m.c.vistaVR());
  const ok = montar({ sistema: true, enfocada: true }); ok.c.pedir("q1"); ok.esperas[0](); assert.equal(ok.c.forma(), "sistema");
});
