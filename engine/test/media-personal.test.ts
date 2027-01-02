import { test } from "node:test";
import assert from "node:assert/strict";
import { personalScreen } from "../apps/plaza/pantalla-personal.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import type { ControlVideo } from "../packages/render/src/medios.ts";

class Element {
  children: Element[] = [];
  events = new Map<string, () => void>();
  attrs = new Map<string, string>();
  hidden = false; value = ""; valueAsNumber = 0; textContent = "";
  parentElement: Element | null = null;
  constructor(readonlyTag = "") { this.tag = readonlyTag; }
  tag: string;
  matches(tags: string) { return tags.split(", ").includes(this.tag); }
  querySelector(tags: string) { return this.children.find(child => child.matches(tags)); }
  // As in the DOM, appending moves a node: the panel lends its audio controls to the viewer.
  append(...children: Element[]) {
    for (const child of children) {
      const from = child.parentElement;
      if (from) from.children.splice(from.children.indexOf(child), 1);
      child.parentElement = this; this.children.push(child);
    }
  }
  addEventListener(name: string, handler: () => void) { this.events.set(name, handler); }
  setAttribute(name: string, value: string) { this.attrs.set(name, value); }
}
function output(audio: boolean): ControlVideo {
  let degrees: 0 | 180 | 360 = 0, volume = 1, muted = false;
  return {
    pausado: () => false, alternarPausa: () => assert.fail(), parar: () => assert.fail(),
    audioAvailable: () => audio, volumen: () => volume, fijarVolumen(v) { volume = v; },
    silenciado: () => muted, alternarSilencio() { muted = !muted; },
    panorama: () => degrees, setPanorama(d) { degrees = d; },
  };
}

test("personal screen controls follow the selection and reject stale edits in both languages", () => {
  Object.assign(globalThis, { document: { createElement: (tag: string) => new Element(tag) } });
  const a = output(true), b = output(false);
  let chosen: ControlVideo | null = a;
  const panel = personalScreen(() => chosen);
  const section = panel.section as unknown as Element;
  const [view, hint, audio] = section.children;
  const [label, select] = view.children;
  const [sound, mute] = audio.children;
  const [level, range] = sound.children;
  const [slider, value] = range.children;
  fijarIdioma("en"); panel.paint();
  assert.equal(label.textContent, "View"); assert.ok(hint.hidden);
  select.value = "180"; select.events.get("change")!();
  slider.valueAsNumber = 24; slider.events.get("input")!(); mute.events.get("click")!();
  assert.deepEqual([a.panorama!(), a.volumen(), a.silenciado()], [180, 0.24, true]);
  assert.equal(value.textContent, "24 %"); assert.ok(!hint.hidden);
  assert.equal(mute.attrs.get("aria-pressed"), "true");
  chosen = b; fijarIdioma("es"); select.value = "360"; select.events.get("change")!();
  assert.equal(b.panorama!(), 0); assert.ok(mute.hidden); assert.ok(slider.hidden);
  assert.equal(level.textContent, "Esta salida no tiene audio");
  select.value = "360"; select.events.get("change")!();
  assert.equal(b.panorama!(), 360);
  slider.valueAsNumber = 50; slider.events.get("input")!(); mute.events.get("click")!();
  assert.deepEqual([b.volumen(), b.silenciado()], [1, false]);
  // The selection changed without a repaint: the first input only repaints, for the slider and for mute.
  chosen = a; slider.valueAsNumber = 50; slider.events.get("input")!();
  assert.equal(a.volumen(), 0.24);
  assert.equal(select.value, "180"); assert.equal(slider.valueAsNumber, 24);
  chosen = b; panel.paint(); chosen = a; mute.events.get("click")!();
  assert.equal(a.silenciado(), true);
  assert.ok(!mute.hidden); assert.ok(!slider.hidden);
  const viewer = new Element();
  panel.paint(viewer as unknown as HTMLElement);
  assert.deepEqual([viewer.children.length, section.children.includes(audio)], [1, false]);
  assert.equal(level.textContent, "Volumen");
  mute.events.get("click")!();
  assert.equal(a.silenciado(), false); assert.equal(audio.parentElement, viewer);
  panel.paint(); assert.equal(audio.parentElement, section); assert.equal(viewer.children.length, 0);
  chosen = null; panel.paint(); assert.ok(section.hidden); assert.ok(audio.hidden);
});
