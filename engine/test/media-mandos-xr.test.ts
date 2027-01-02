import { test } from "node:test";
import assert from "node:assert/strict";
import { crearAreaVR, type VistaArea } from "../apps/plaza/constructor-xr-area.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";

function setup(id = "r", lang: "es" | "en" = "es") {
  fijarIdioma(lang);
  const file = (id: string, fuenteVideo = "") => ({ id, tipo: "video", modelo: "a".repeat(64), ext: "mp4", fuenteVideo });
  const source = file("a"), replica = { ...file("r", "a"), ext: "webm" }, other = file("b");
  const list = [source, replica, other], sent: unknown[][] = [], notes: string[] = [];
  const estado = { puede: true, seleccionado: id, ultimoRechazo: "denied", error: "" };
  let clock: { sonando: boolean; desdeMs: number; ms: number } | undefined;
  let event!: (name: string) => void, pick!: (n: number) => void, ray!: (n: number) => void;
  let dialog: Parameters<NonNullable<VistaArea["vr"]["dialogo"]>>[0] = null;
  const view: VistaArea = {
    vr: { dialogo(d) { dialog = d; }, nota(s) { notes.push(s); }, onElegir(fn) { pick = fn; } },
    manos: { on(fn) { ray = fila => fn({ tipo: "panel", fila }); } },
  };
  const panel = crearAreaVR({ estado, lista: () => list, objeto: key => list.find(x => x.id === key) ?? null,
    escuchar(fn) { event = fn; return () => {}; }, vincularVideo() { throw Error("unexpected link"); },
    relojVideo(key) { return key === "a" ? clock : undefined; },
    mandarVideo(...args) { sent.push(args); return estado.error ? { ok: false, why: estado.error } : { ok: true }; },
  }, view, () => estado.puede);
  panel.abrir(id);
  return { panel, view, source, replica, estado, sent, notes, event, pick, ray, dialog: () => dialog,
    update(ms: number, sonando = false) { clock = { ms, sonando, desdeMs: 200 }; event("relojVideo"); } };
}

test("both input paths address only the source and preserve the replica selection", () => {
  const t = setup(); assert.equal(t.dialog()!.opciones[2], "Mando compartido");
  t.ray(3); assert.match(t.dialog()!.texto, /Bucle automático/);
  t.panel.apuntar("b"); t.pick(2); t.event("hecho");
  assert.match(t.dialog()!.texto, /Solicitud enviada/);
  t.update(12500); assert.match(t.dialog()!.texto, /Pausa en 12,5 s/);
  const before = t.dialog(); t.event("estado"); assert.equal(t.dialog(), before);
  t.ray(1); t.update(12500, true); assert.match(t.dialog()!.texto, /Marcha desde 12,5 s/);
  t.pick(4); assert.equal(t.dialog()!.nombre, "Origen de vídeo");
  assert.equal(t.estado.seleccionado, "r"); assert.deepEqual(t.sent, [["a", "pausa", 0], ["a", "play", 0]]);
});

test("absolute milliseconds are staged through remote changes, bounded and sent only on apply", () => {
  const t = setup("a", "en"); t.pick(3); t.update(11500); t.pick(3); t.pick(2); t.update(0, true); t.ray(4);
  assert.equal(t.dialog()!.opciones[0], "Apply 12.5 s"); assert.deepEqual(t.sent, []); t.pick(1);
  t.update(1999999999); t.pick(3); t.pick(2); t.pick(4); t.pick(1);
  t.pick(3); t.pick(4); t.pick(3); t.pick(2); t.pick(1); t.pick(4); t.pick(1);
  assert.deepEqual(t.sent, [["a", "posicion", 12500], ["a", "posicion", 2000000000], ["a", "posicion", 0]]);
});

test("show local and server errors without taking a conversation back", () => {
  const t = setup("r", "en"); t.pick(3); t.estado.error = "offline"; t.pick(2);
  assert.match(t.dialog()!.texto, /offline/); t.estado.error = ""; t.pick(1); t.event("rechazado");
  assert.match(t.notes.at(-1)!, /Server rejection: denied/);
  const npc = { nombre: "NPC", texto: "", opciones: [] }; t.view.vr.dialogo!(npc);
  t.update(20); t.ray(2); t.pick(1); assert.equal(t.dialog(), npc); assert.equal(t.sent.length, 2);
});

test("ignore stale confirmations after relinking, revocation or a selection change", () => {
  for (const change of ["link", "permiso", "seleccion"]) {
    const t = setup(); t.pick(3); t.pick(3); t.pick(4);
    if (change === "link") t.replica.fuenteVideo = "b";
    else if (change === "permiso") t.estado.puede = false;
    else t.estado.seleccionado = "b";
    t.ray(1); t.event(change); assert.deepEqual(t.sent, []);
    if (change !== "link") assert.equal(t.dialog(), null);
  }
});

test("standalone screens, web, live, external and chained sources have no shared controls", () => {
  assert.notEqual(setup("b").dialog()!.opciones[2], "Mando compartido");
  for (const bad of [{ tipo: "web" }, { ext: "live" }, { modelo: "https://example.invalid" }, { fuenteVideo: "b" }]) {
    const t = setup(); Object.assign(t.source, bad); t.event("estado");
    assert.notEqual(t.dialog()!.opciones[2], "Mando compartido");
  }
});