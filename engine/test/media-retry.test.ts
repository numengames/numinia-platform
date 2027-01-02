import { test } from "node:test";
import assert from "node:assert/strict";
import { montarVideoMandos } from "../apps/plaza/video-mandos.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

class ElementStub {
  tag: string;
  textContent = "";
  children: ElementStub[] = [];
  click?: () => void;
  constructor(tag: string) { this.tag = tag; }
  append(...nodes: ElementStub[]) { this.children.push(...nodes); }
  setAttribute() {}
  addEventListener(event: string, fn: () => void) { if (event === "click") this.click = fn; }
}

test("the nearby action and native button offer local playback in both languages even for an editor", () => {
  const panel = new ElementStub("section");
  Object.assign(globalThis, { document: { hidden: true, head: { appendChild() {} }, createElement: (tag: string) => new ElementStub(tag) } });
  const retries: boolean[] = [];
  let editor = false, live = false, panels = 0;
  const bar = montarVideoMandos({ panel: panel as unknown as HTMLElement, lista: () => [{ id: "s", tipo: "video", x: 0, z: 1 }],
    puedeCambiar: () => editor, watching: () => live, abrirPantalla: () => { panels++; },
    controlVideo: () => ({ playbackBlocked: () => true, pausado: () => false, alternarPausa: retry => retries.push(!!retry),
      silenciado: () => true, volumen: () => 1, parar() {}, fijarVolumen() {}, alternarSilencio() {} }) });
  for (const language of ["en", "es"]) {
    fijarIdioma(language); editor = language === "es";
    const action = bar.cerca(0, 0)[0];
    assert.equal(action.prompt, editor ? "reproducir vídeo en este dispositivo" : "play video on this device");
    assert.ok(action.local().ok);
    const button = panel.children.find(child => child.textContent === (editor ? "Reproducir vídeo" : "Play video"));
    assert.equal(button?.tag, "button"); button!.click!();
  }
  assert.deepEqual(retries, [true, true, true, true]); assert.equal(panels, 0);
  live = true; bar.cerca(0, 0)[0].local(); assert.equal(panels, 1);
});
