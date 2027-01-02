import { test } from "node:test";
import assert from "node:assert/strict";
import { crearEnlacesVideo } from "../apps/plaza/constructor-video.ts";
import type { Obj, Res } from "../apps/plaza/constructor-tipos.ts";
import { conectarLibro } from "../apps/plaza/libro-contexto.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

class ElementStub extends EventTarget {
  children: ElementStub[] = []; style = {}; role = ""; value = ""; textContent = ""; disabled = false;
  append(...nodes: ElementStub[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: ElementStub[]) { this.children = nodes; }
  setAttribute(name: string, value: string) { Reflect.set(this, name, value); }
  fire(name = "click") { this.dispatchEvent(new Event(name)); }
}
Object.assign(globalThis, { document: { createElement: () => new ElementStub() } });
function setup() {
  fijarIdioma("en");
  const source: Obj = { id: "s", tipo: "video", modelo: "b".repeat(64), ext: "webm" };
  const mirror: Obj = { ...source, id: "m", fuenteVideo: "s", ext: "mp4" };
  const list = [source, mirror];
  const estado = { puede: true, seleccionado: "m", seleccionados: ["m"], ultimoRechazo: "", modo: "" };
  const calls: unknown[][] = [], messages: string[] = [];
  let clock: { sonando: boolean; desdeMs: number; ms: number } | undefined;
  let now: number | null = null, result: Res = { ok: true }, scans = 0;
  conectarLibro(() => ({ session: { relojServidorMs: () => now } }));
  const ui = crearEnlacesVideo({ estado, lista: () => { scans++; return list; }, objeto: id => list.find(o => o.id === id) ?? null,
    vincularVideo: () => ({ ok: true }), relojVideo: id => id === "s" ? clock : undefined,
    mandarVideo(id, action, ms) { calls.push([id, action, ms]); return result; } }, () => true,
    (r, text) => messages.push(r.ok ? text : r.why));
  ui.pintar();
  const slot = (ui.el as unknown as ElementStub).children.find(node => node.children[0]?.children.some(c => c.role === "timer"))!;
  const [title, , status, time, play, pause, slider, number, seek] = slot.children[0].children;
  return { source, mirror, estado, ui, calls, messages, slot, title, status, time, play, pause, slider: slider.children[1], number: number.children[1], seek,
    fail() { result = { ok: false, why: "offline" }; }, scans: () => scans,
    tick(t: number | null, running = true) { now = t; clock = { sonando: running, desdeMs: 1000, ms: 12500 }; ui.pintar(); } };
}

test("mirror targets the source only on release; the shared clock is authoritative and bilingual", () => {
  const x = setup();
  assert.equal(x.status.role, "status"); assert.equal(x.time.role, "timer");
  x.play.fire(); assert.match(x.messages[0], /Request sent/); assert.match(x.status.textContent, /Automatic/);
  x.tick(null); assert.match(x.time.textContent, /Waiting/);
  x.tick(900); assert.equal(x.time.textContent, "12.5 s");
  x.slider.value = "13.125"; x.slider.fire("input"); x.tick(3000);
  assert.equal(x.time.textContent, "14.5 s"); assert.equal(x.calls.length, 1); assert.equal(x.scans(), 2);
  x.slider.fire("change"); x.fail(); x.pause.fire(); assert.equal(x.messages.at(-1), "offline");
  assert.deepEqual(x.calls, [["s", "play", undefined], ["s", "posicion", 13125], ["s", "pausa", undefined]]);
  fijarIdioma("es"); x.tick(null, false);
  assert.match(x.title.textContent, /Archivo compartido/); assert.match(x.status.textContent, /pausa/);
  assert.equal(x.time.textContent, "12.5 s");
});

test("an independent source with mirrors accepts absolute positions only within bounds", () => {
  const x = setup(); x.estado.seleccionado = "s"; x.estado.seleccionados = ["s"]; x.ui.pintar();
  const controls = x.slot.children[0].children;
  for (const value of ["", "-1", "2000001", "0", "12.5", "2000000"]) {
    const n = controls[7].children[1]; n.value = value; n.fire("input"); controls[8].fire();
  }
  assert.deepEqual(x.calls, [["s", "posicion", 0], ["s", "posicion", 12500], ["s", "posicion", 2000000000]]);
  x.mirror.fuenteVideo = ""; controls[4].fire(); assert.equal(x.slot.children.length, 0); assert.equal(x.calls.length, 3);
});

test("revocation, stale drags, web, URLs and broken links never send commands", () => {
  for (const change of [{ tipo: "web" }, { modelo: "https://example.invalid/a.mp4" }, { fuenteVideo: "m" }, { ext: "png" }]) {
    const x = setup(); Object.assign(x.source, change); x.play.fire();
    assert.equal(x.slot.children.length, 0); assert.deepEqual(x.calls, []);
  }
  const x = setup(); x.slider.fire("input"); x.estado.puede = false; x.ui.pintar();
  assert.equal(x.slot.children.length, 0); x.estado.puede = true; x.ui.pintar();
  x.slider.fire("change"); x.estado.seleccionados.push("s"); x.slot.children[0].children[4].fire();
  assert.deepEqual(x.calls, []); assert.equal(x.slot.children.length, 0);
});