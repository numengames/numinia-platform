import { test } from "node:test";
import assert from "node:assert/strict";
import { crearEnlacesVideo } from "../apps/plaza/constructor-video.ts";
import type { Obj, Res } from "../apps/plaza/constructor-tipos.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

class NodeStub extends EventTarget {
  tag: string; children: NodeStub[] = []; style = {}; role = ""; value = ""; textContent = ""; disabled = false; hidden = false;
  constructor(tag: string) { super(); this.tag = tag; }
  append(...nodes: NodeStub[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: NodeStub[]) { this.children = nodes; }
  setAttribute(name: string, value: string) { Reflect.set(this, name, value); }
  choose(value: string) { this.value = value; this.dispatchEvent(new Event("change")); }
  click() { this.dispatchEvent(new Event("click")); }
}
Object.assign(globalThis, { document: { createElement: (tag: string) => new NodeStub(tag) } });
function setup() {
  fijarIdioma("en");
  const video = (id: string): Obj => ({ id, tipo: "video", ext: "mp4", modelo: "a".repeat(64), nombre: "<screen>" });
  const target = video("t"), source = video("s"), other = video("b");
  other.ext = "webm";
  const list = [target, source, other, { ...video("r"), fuenteVideo: "s" }, { ...video("w"), tipo: "web" },
    { ...video("url"), modelo: "https://example.invalid/a.mp4" }, { ...video("x"), ext: "png" }];
  const estado = { puede: true, seleccionado: "t", seleccionados: ["t"], ultimoRechazo: "", modo: "" };
  const calls: string[][] = [], messages: string[] = [];
  let result: Res = { ok: true }, scans = 0;
  const ui = crearEnlacesVideo({ estado, lista: () => { scans++; return list; }, objeto: id => list.find(o => o.id === id) ?? null,
    vincularVideo(id, from) { calls.push([id, from]); return result; } }, () => true,
    (r, text) => messages.push(r.ok ? text : r.why));
  ui.pintar();
  const [status, label, apply, disconnect] = (ui.el as unknown as NodeStub).children;
  const [title, select] = label.children;
  return { ui, status, title, select, apply, disconnect, target, source, other, estado, calls, messages,
    fail() { result = { ok: false, why: "offline" }; }, scans: () => scans };
}

test("labelled file choices exclude self, mirrors, web and non-files; changing language preserves a draft", () => {
  const { ui, status, select, title, apply, disconnect, calls, scans } = setup();
  assert.equal(status.role, "status");
  assert.equal(select.tag, "select");
  assert.match(title.textContent, /Video file/);
  assert.deepEqual(select.children.map(n => n.value), ["", "s", "b"]);
  assert.equal(select.children[1].textContent, "<screen> · s");
  assert.ok(apply.disabled && disconnect.hidden);
  select.choose("b"); ui.pintar(); assert.equal(scans(), 1);
  fijarIdioma("es"); ui.pintar();
  assert.match(title.textContent, /Origen/); assert.equal(select.value, "b");
  assert.equal(apply.textContent, "Aplicar origen"); assert.deepEqual(calls, []);
});

test("sending is not confirmation; change and disconnect follow authoritative state even with a late source", () => {
  const { ui, status, select, apply, disconnect, target, calls, messages, fail } = setup();
  select.choose("s"); apply.click();
  assert.match(messages[0], /Request sent/); assert.match(status.textContent, /own file/);
  assert.equal(select.value, ""); assert.ok(disconnect.hidden);
  target.fuenteVideo = "s"; ui.pintar();
  assert.equal(status.textContent, "Mirror of <screen> · s."); assert.ok(!disconnect.hidden);
  select.choose("b"); apply.click(); assert.equal(select.value, "s");
  target.fuenteVideo = "b"; ui.pintar(); disconnect.click();
  assert.deepEqual(calls, [["t", "s"], ["t", "b"], ["t", ""]]);
  assert.equal(select.value, "b");
  target.fuenteVideo = "late"; ui.pintar(); assert.match(status.textContent, /unavailable/);
  fail(); disconnect.click(); assert.equal(messages.at(-1), "offline"); assert.ok(!disconnect.hidden);
  target.fuenteVideo = ""; ui.pintar(); assert.ok(disconnect.hidden);
});

test("a stale click cannot affect another selection, an upstream screen or a revoked builder", () => {
  const { ui, estado, source, other, select, apply, calls } = setup();
  select.choose("b"); other.fuenteVideo = "s"; apply.click();
  select.choose("s"); estado.seleccionado = source.id; estado.seleccionados = [source.id]; apply.click();
  assert.ok(select.disabled);
  estado.seleccionado = "t"; estado.seleccionados = ["t"]; ui.pintar();
  select.choose("s"); estado.puede = false; apply.click(); assert.ok(ui.el.hidden);
  estado.puede = true; estado.seleccionados.push("s"); ui.pintar(); assert.ok(ui.el.hidden);
  estado.seleccionados = ["w"]; estado.seleccionado = "w"; ui.pintar(); assert.ok(ui.el.hidden);
  assert.deepEqual(calls, []);
});
