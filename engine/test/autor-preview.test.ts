import test from "node:test";
import assert from "node:assert/strict";
import { defaults, previewStyles, sampleScene, samples } from "../apps/plaza/autor-preview.ts";
import { caja, estados, nuevo } from "../apps/plaza/autor-modelo.ts";
import { crearOrbita } from "../packages/render/src/camara-orbita.ts";

import { colocar, estadoDe } from "../apps/plaza/autor-comparar.ts";
import { referencias } from "../apps/plaza/autor-catalogo.ts";

const active = new Set(estados);

test("Comparison reflows unedited samples at the target size instead of stretching their offsets", () => {
  const source = samples(active, defaults(), 1280, 720);
  const boxes = new Map([...source].map(([id, s]) => [id, s.box] as const));
  for (const [width, height, zoom] of [[2560, 1440, 1], [900, 600, 1], [1920, 1080, 1.5]]) {
    const target = samples(active, defaults(), width / zoom, height / zoom);
    for (const plan of [undefined, nuevo("Draft")]) {
      const frames = colocar(boxes, width, height, zoom, new Set(), plan, target);
      const notices = frames.get("hud.avisos")!;
      const skills = frames.get("hud.habilidades")!;
      assert.equal(notices.x + notices.w / 2, width / 2);
      assert.ok(Math.abs(skills.y + skills.h - (height - 64 * zoom)) < 1e-8);
      assert.equal(skills.recorte, false);
      assert.equal(frames.get("hud.chat")!.x, 16 * zoom);
    }
  }
});

test("Explicit draft geometry wins over sample anchors even when it clips", () => {
  const plan = nuevo("Draft");
  const edited = plan.piezas["hud.avisos"] = caja(.9, .25, 300, 90);
  const frames = colocar(new Map([["hud.avisos", edited]]), 900, 600, 1.5, new Set(), plan,
    samples(active, defaults(), 600, 400));
  assert.deepEqual(frames.get("hud.avisos"), { x: 810, y: 150, w: 450, h: 135, scale: 1.5, oculta: false, condicional: false, recorte: true });
  assert.deepEqual(edited, caja(.9, .25, 300, 90));
});

test("Comparison frames keep the scale that recovers each untransformed size", () => {
  const plan = nuevo("Draft");
  plan.barras.push({ id: "barra-pc-1", nombre: "A", columnas: 2, hueco: 44, espacio: 8 });
  plan.piezas["barra-pc-1"] = { ...caja(.2, .2), escala: 1.2 };
  plan.piezas["camara-abrir"] = { ...caja(), barra: "barra-pc-1", slot: 0, buttonSize: 60 };
  const source = samples(active, defaults(), 600, 400);
  const boxes = new Map([["hud.chat", source.get("hud.chat")!.box], ...Object.entries(plan.piezas)]);
  const frames = colocar(boxes, 900, 600, 1.5, new Set(["camara-abrir"]), plan, source);
  // Sample text is measured at w/scale × h/scale before the preview transform.
  const size = (id: string) => { const f = frames.get(id)!; return [f.w / f.scale, f.h / f.scale].map(Math.round); };
  const chat = source.get("hud.chat")!.box;
  assert.deepEqual(size("hud.chat"), [chat.w, chat.h].map(Math.round));
  assert.deepEqual(size("camara-abrir"), [60, 60]);
});

test("A button inside a conditional or hidden bar compares as its bar does", () => {
  const plan = nuevo("Draft");
  plan.barras.push({ id: "barra-pc-1", nombre: "A", columnas: 2, hueco: 44, espacio: 8 });
  const bar = plan.piezas["barra-pc-1"] = { ...caja(.2, .2), regla: "Combate" };
  plan.piezas["camara-abrir"] = { ...caja(), barra: "barra-pc-1", slot: 0 };
  const frame = () => colocar(new Map(Object.entries(plan.piezas)), 1280, 720, 1, new Set(["camara-abrir"]), plan).get("camara-abrir")!;
  assert.equal(frame().condicional, true);
  assert.equal(frame().oculta, false);
  bar.regla = "Oculto";
  assert.equal(frame().oculta, true);
});

test("Comparison reports a reassigned function although the button did not move", () => {
  const frame = colocar(new Map([["camara-abrir", caja(.1, .1)]]), 1280, 720, 1, new Set()).get("camara-abrir")!;
  assert.equal(estadoDe(frame, { ...frame }, ""), "");
  assert.equal(estadoDe(frame, { ...frame }, "avisos-abrir"), "changed");
  assert.equal(estadoDe(frame, { ...frame, x: 0 }, ""), "changed");
  assert.equal(estadoDe(undefined, frame, ""), "added");
  assert.equal(estadoDe(frame, undefined, ""), "removed");
});

test("Every simulated component can be edited and saved under a registered id", () => {
  const ids = new Set(referencias().ids);
  const scene = samples(new Set(estados), defaults(), 1920, 1080);
  assert.deepEqual([...scene.keys()].filter(id => !ids.has(id)), []);
});

test("Filtered samples mask only their own live frames until the simulation is cleared", () => {
  const selected = new Set(["Habilidad", "Combate", "Aviso"]);
  const scene = sampleScene(selected, defaults(), 1280, 720, "minimo");
  assert.deepEqual(scene.suppressed, new Set(["hud.habilidades", "hud.personaje"]));
  assert.deepEqual([...scene.fixtures.keys()], ["hud.avisos"]);
  assert.equal(sampleScene(selected, defaults(), 1280, 720, "normal").suppressed.size, 0);
  assert.equal(sampleScene(new Set(), defaults(), 1280, 720, "minimo").suppressed.size, 0);
});

test("Preview cleanup preserves live HUD updates, original priorities and absent properties", () => {
  const properties = new Map<string, [string, string]>();
  const style = {
    getPropertyValue: (key: string) => properties.get(key)?.[0] ?? "",
    getPropertyPriority: (key: string) => properties.get(key)?.[1] ?? "",
    setProperty(key: string, value: string, priority = "") { properties.set(key, [value, priority]); },
    removeProperty(key: string) { properties.delete(key); return ""; },
  } as CSSStyleDeclaration;
  const styles = previewStyles();
  style.setProperty("opacity", "0.7", "important");
  style.setProperty("--progreso", "0");
  styles.set(style, "opacity", "0");
  styles.set(style, "scale", "2");
  styles.set(style, "translate", "10px");
  assert.deepEqual(properties.get("opacity"), ["0", "important"]);
  style.setProperty("--progreso", "0.8");
  style.setProperty("translate", "20px");
  styles.restore();
  styles.restore();
  assert.deepEqual(properties.get("opacity"), ["0.7", "important"]);
  assert.equal(properties.has("scale"), false);
  assert.equal(style.getPropertyValue("--progreso"), "0.8");
  assert.equal(style.getPropertyValue("translate"), "20px");
});

test("Combined fixtures respect density and leave the options unchanged", () => {
  const options = defaults();
  const full = samples(active, options, 1280, 720);
  const minimal = samples(active, options, 1280, 720, "minimo");
  assert.equal(full.size, estados.length - 1); // The adventure and its objective share one frame.
  assert.equal(full.get("hud.avisos")?.lines.length, 3);
  assert.deepEqual(minimal.get("hud.avisos")?.lines, full.get("hud.avisos")?.lines.slice(-1));
  assert(!minimal.has("hud.habilidades"));
  assert.equal(full.get("hud.habilidades")?.cooldown, 4);
  assert.equal(full.get("inventario")?.inventory, 0);
  assert.equal(full.get("hud.ahora")?.meter, .4);
  assert.deepEqual(options, defaults());
  assert.equal(samples(new Set(), options, 1280, 720).size, 0);
});

test("Variants are independent, including ready, completed, and a full bag", () => {
  const values = {...defaults(), bag: 1, Objetivo: 2, Habilidad: 0, dialogue: 1};
  const next = samples(active, values, 1440, 900);
  assert.equal(next.get("inventario")?.inventory, 42);
  assert.equal(next.get("hud.ahora")?.meter, 1);
  assert.equal(next.get("hud.habilidades")?.cooldown, 0);
  assert.equal(next.get("dialogo")?.lines.length, 2);
  assert.equal(next.get("hud.avisos")?.lines.length, 3);
});

test("Preview obeys distance caps and solid walls without changing the play orbit", () => {
  const orbit = crearOrbita();
  orbit.mundo({inicio: "tercera", max: 2, giro: null});
  orbit.llegar();
  const feet = {x: 0, y: 0, z: 0};
  const pose = () => ({...feet, fx: 0, fy: 0, fz: 0, dentro: false});
  const before = orbit.pose(feet, pose());
  const heading = {...orbit.ahora};
  const target = {...orbit.meta};
  const preview = {yaw: Math.PI / 2, pitch: 0, dist: 4};
  assert.equal(orbit.pose(feet, pose(), preview).x, 2);
  orbit.malla(() => .75);
  assert.equal(orbit.pose(feet, pose(), preview).x, .75);
  orbit.malla(null);
  assert.deepEqual(orbit.pose(feet, pose()), before);
  assert.deepEqual(orbit.ahora, heading);
  assert.deepEqual(orbit.meta, target);
});
