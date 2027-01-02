import { test } from "node:test";
import assert from "node:assert/strict";
import { crearAreaVR, type VistaArea } from "../apps/plaza/constructor-xr-area.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";

function setup(lang: "es" | "en" = "es") {
  fijarIdioma(lang);
  const screen = (id: string, fuenteVideo = "", tipo = "video") => ({ id, tipo, fuenteVideo, nombre: `Screen ${id}` });
  const objects = [screen("a"), screen("web", "", "web"), screen("b"), screen("r", "b"), screen("c")];
  const sent: string[][] = [], notes: string[] = [];
  let dialog: Parameters<NonNullable<VistaArea["vr"]["dialogo"]>>[0] = null;
  let choose!: (row: number) => void, event!: (name: string) => void, press!: (e: { tipo: string; fila: number }) => void;
  const state = { seleccionado: "a", ultimoRechazo: "", puede: true, error: "" };
  const client = {
    estado: state, objeto: (id: string) => objects.find(x => x.id === id) ?? null, lista: () => objects,
    escuchar(fn: typeof event) { event = fn; return () => {}; },
    vincularVideo(id: string, source: string) {
      sent.push([id, source]);
      return state.error ? { ok: false as const, why: state.error } : { ok: true as const };
    },
  };
  const view: VistaArea = {
    vr: { dialogo(d) { dialog = d; }, nota(s) { notes.push(s); }, onElegir(fn) { choose = fn; } },
    manos: { on(fn) { press = fn; } },
  };
  const panel = crearAreaVR(client, view, () => state.puede);
  return { panel, client, state, sent, notes, view, event, choose, dialog: () => dialog, ray: (fila: number) => press({ tipo: "panel", fila }) };
}

test("browse independent screens, change source and disconnect only on confirmation", () => {
  const t = setup();
  assert.ok(t.panel.abrir("a"));
  t.choose(2);
  assert.match(t.dialog()!.texto, /Ahora: archivo propio.*Screen b/);
  t.choose(2);
  assert.match(t.dialog()!.texto, /Screen c/);
  assert.deepEqual(t.sent, []);
  t.ray(3);
  t.event("hecho");
  assert.match(t.dialog()!.texto, /Ahora: archivo propio/);
  t.client.objeto("a")!.fuenteVideo = "c"; t.event("estado");
  assert.match(t.dialog()!.texto, /Ahora: Screen c/);
  assert.ok(t.panel.apuntar("b")); t.choose(3);
  t.client.objeto("a")!.fuenteVideo = "b"; t.event("estado");
  t.choose(1);
  assert.equal(t.dialog()!.opciones[2], "Desconectar");
  t.choose(3);
  assert.deepEqual(t.sent, [["a", "c"], ["a", "b"], ["a", ""]]);
  assert.equal(t.state.seleccionado, "a");
});

test("English panel retains candidate, destination and rejection across unrelated updates", () => {
  const t = setup("en"); t.panel.abrir("a");
  assert.equal(t.dialog()!.nombre, "Video source");
  t.panel.apuntar("b"); t.state.error = "offline"; t.choose(3);
  assert.match(t.dialog()!.texto, /offline/);
  t.state.error = ""; t.choose(3); t.event("hecho");
  t.state.ultimoRechazo = "denied"; t.event("rechazado");
  const before = t.dialog(); t.event("estado");
  assert.equal(t.dialog(), before);
  assert.match(before!.texto, /Now: own file.*Screen b.*denied/);
  assert.equal(t.notes.at(-1), "No: denied");
  assert.equal(t.state.seleccionado, "a");
  t.choose(4); assert.equal(t.dialog(), null);
});

test("only a pending request announces a late refusal without reopening the panel", () => {
  const t = setup(); t.panel.abrir("a"); t.state.ultimoRechazo = "denied";
  t.event("rechazado"); assert.deepEqual(t.notes, []);
  t.choose(2); t.choose(3); t.choose(4); t.event("rechazado");
  assert.equal(t.notes.at(-1), "No: denied"); assert.equal(t.dialog(), null);
});

test("a stale choice, a replica or a destination feeding another screen cannot create a chain", () => {
  const t = setup(); t.panel.abrir("a");
  assert.ok(t.panel.apuntar("r")); t.choose(3);
  t.panel.apuntar("c"); t.client.objeto("c")!.fuenteVideo = "b"; t.choose(3);
  t.panel.apuntar("b"); t.client.objeto("r")!.fuenteVideo = "a"; t.event("estado");
  assert.match(t.dialog()!.texto, /primero sus réplicas/);
  t.choose(1); t.choose(3);
  assert.deepEqual(t.sent, []);
});

test("permission, selection and other conversations take precedence over both input paths", () => {
  const t = setup(); t.state.puede = false;
  assert.equal(t.panel.abrir("a"), false);
  t.state.puede = true; t.panel.abrir("a"); t.choose(2);
  t.state.seleccionado = "c"; t.ray(3); t.event("seleccion");
  assert.equal(t.dialog(), null);
  t.panel.abrir("c"); t.choose(2); t.state.puede = false; t.choose(3); t.event("permiso");
  assert.equal(t.dialog(), null);
  t.state.puede = true; t.panel.abrir("c"); t.choose(2);
  const other = { nombre: "NPC", texto: "", opciones: [] };
  t.view.vr.dialogo!(other); t.event("estado"); t.ray(3); t.choose(3);
  assert.equal(t.panel.abrir("c"), false); t.panel.parar();
  assert.equal(t.dialog(), other); assert.deepEqual(t.sent, []);
});
