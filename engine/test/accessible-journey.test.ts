import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
import { montarReconexion } from "../apps/plaza/reconexion-ui.ts";
import { montarInteraccion } from "../apps/plaza/interactuar.ts";
import { paintEntry } from "../apps/plaza/boton-listo.ts";
import type { TransporteReconectable } from "../packages/client/src/reconexion.ts";

const source = (name: string) => readFileSync(new URL(`../apps/plaza/${name}`, import.meta.url), "utf8");
const html = source("index.html");

test("XR entry uses the current locale even on an early activation", () => {
  const entry = source("botones-entrada.ts");
  assert.match(source("main.ts"), /^montarBotonesEntrada\(/m);
  assert.equal(entry.split("decirALectores(motivoPreparando())").length - 1, 2);
  for (const id of ["ar", "vr"]) {
    const mode = id.toUpperCase();
    const [tag] = html.match(new RegExp(`<button\\b[^>]*\\sid="${id}"[^>]*>`)) ?? [];
    assert.ok(tag, `${mode} entry button`);
    assert.match(tag, /\stype="button"/);
    assert.match(tag, /\shidden(?=\s|>)/, `${mode} starts hidden`);
    assert.ok(tag.includes(`data-en="Enter ${mode}"`) && tag.includes(`data-es="Entrar en ${mode}"`));
    const support = entry.indexOf(`view.${id}Supported().then((ok) => {`);
    const reveal = entry.indexOf(`${id}Btn.hidden = false`);
    assert.ok(support >= 0 && reveal > support, `${mode} waits for device support`);
    assert.match(entry.slice(support, reveal), /=> \{\s*if \(!ok\) return;/);
    assert.ok(entry.includes(`tx("Enter ${mode}", "Entrar en ${mode}")`) && entry.includes(`tx("Leave ${mode}", "Salir de ${mode}")`));
    assert.ok(entry.includes(`paintEntry(${id}Btn, !espera,`));
  }
});

test("progress is available on book focus without live distance updates", () => {
  assert.match(html, /<button id="misiones"[^>]*aria-controls="libro"[^>]*aria-describedby="mision-seguida"/);
  assert.match(html, /<p id="mision-seguida" hidden>/);
  assert.match(html, /id="mision-completada" role="status" aria-live="polite" aria-atomic="true"/);
  assert.ok(source("misiones.ts").includes('titulo.setAttribute("aria-describedby", o.linea.id)'));
});

class ElementStub extends EventTarget {
  hidden = true; id = ""; textContent = ""; type = ""; focused = false;
  children: (string | ElementStub)[] = [];
  attrs = new Map<string, string>();
  getAttribute(key: string) { return this.attrs.get(key) ?? null; }
  setAttribute(key: string, value: string) { this.attrs.set(key, value); }
  title = "";
  removeAttribute(key: string) { this.attrs.delete(key); if (key === "title") this.title = ""; }
  append(...items: (string | ElementStub)[]) { this.children.push(...items); }
  replaceChildren(...items: (string | ElementStub)[]) { this.children = items; }
  focus() { this.focused = true; }
  blur() { this.focused = false; }
  classList = { add() {}, remove() {} };
  style = { setProperty() {}, removeProperty() {} };
  click(detail: number) { this.dispatchEvent(Object.assign(new Event("click"), { detail })); }
}

test("waiting XR buttons retain distinct names and release their temporary labels when ready", () => {
  const button = new ElementStub();
  try {
    for (const lang of ["es", "en"] as const) {
      fijarIdioma(lang);
      for (const mode of ["AR", "VR"]) {
        const action = lang === "en" ? `Enter ${mode}` : `Entrar en ${mode}`;
        paintEntry(button as unknown as HTMLButtonElement, false, action);
        assert.equal(button.getAttribute("aria-label"), `${lang === "en" ? "Preparing…" : "Preparando…"} ${action}`);
        assert.equal(button.getAttribute("aria-disabled"), "true");
        paintEntry(button as unknown as HTMLButtonElement, true, action);
        assert.equal(button.getAttribute("aria-label"), null);
        assert.equal(button.getAttribute("aria-disabled"), "false");
        assert.equal(button.textContent, action); assert.equal(button.title, "");
      }
    }
  } finally { fijarIdioma("en"); }
});

async function withPage(run: (ticks: (() => void)[]) => Promise<void>) {
  const g = globalThis as Record<string, unknown>;
  const ticks: (() => void)[] = [];
  const page = { document: { createElement: () => new ElementStub(), getElementById: () => null, addEventListener() {} },
    addEventListener() {}, setInterval(fn: () => void) { ticks.push(fn); return 0; } };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(g, page);
  try { await run(ticks); } finally {
    for (const key of Object.keys(page)) if (previous[key]) Object.defineProperty(g, key, previous[key]); else delete g[key];
  }
}

test("retry is a native button and recovery is announced once per outage", () => withPage(async () => {
  const notice = new ElementStub(), messages: string[] = [];
  let notify!: Parameters<TransporteReconectable["alCambiar"]>[0], retries = 0, cuts = 0;
  const transport = { alCambiar(fn: typeof notify) { notify = fn; }, reintentar() { retries++; } } as TransporteReconectable;
  const options = { transporte: transport, aviso: notice as unknown as HTMLElement, alCortar() { cuts++; }, recovered: (text: string) => messages.push(text) };
  montarReconexion(options);
  notify("conectada", 0);
  try {
    for (const lang of ["en", "es"] as const) {
      fijarIdioma(lang);
      notify("reconectando", 1); notify("caida", 6); await Promise.resolve();
      const retry = notice.children.at(-1) as ElementStub;
      assert.equal(retry.type, "button"); assert.ok(retry.focused);
      assert.equal(retry.textContent, lang === "en" ? "Retry" : "Reintentar");
      retry.click(0); notify("reconectando", 1); notify("conectada", 0); notify("conectada", 0);
      assert.ok(notice.hidden); assert.equal(notice.children.length, 0);
    }
    assert.equal(retries, 2); assert.equal(cuts, 2);
    assert.deepEqual(messages, ["Connection restored.", "Conexión restablecida."]);
  } finally { fijarIdioma("en"); }
}));

test("native activation preserves focus; touch and XR share the same target and hold deadline", () => withPage(async (ticks) => {
  let now = 0, hold = 0;
  const button = new ElementStub(), used: string[] = [];
  const target = { feature: "item", key: "cup", name: "Cup", prompt: "take cup", intent: "take", distance: 1 };
  const interaction = montarInteraccion({ boton: button as unknown as HTMLButtonElement,
    view: { renderer: { domElement: new ElementStub() as unknown as HTMLElement }, vr: { active: true } },
    reloj: () => now,
    session: { entity: 1, selfPosition: () => ({ x: 0, y: 0, z: 0 }), features: { reachable: () => [{ ...target, hold }], use(_, key) { used.push(key); return { ok: true }; } } },
    ocupado: () => false, ofrece: () => true });
  interaction.mirar(); await import("../apps/plaza/interactuar-pieza.ts"); interaction.mirar();
  assert.match(button.attrs.get("aria-label") ?? "", /Take cup/);
  button.focus(); button.click(0); assert.ok(button.focused);
  button.click(1); assert.ok(!button.focused);
  interaction.mantener.empezar(); interaction.mantener.soltar();
  assert.deepEqual(used, ["cup", "cup", "cup"]);
  hold = 1; interaction.mirar();
  assert.match(button.getAttribute("aria-label") ?? "", /again to cancel/);
  const advance = (ms: number) => { now += ms; ticks.forEach((tick) => tick()); };
  button.click(0); advance(500); button.click(0); advance(1000);
  button.click(0); button.dispatchEvent(new Event("blur")); advance(1000);
  button.dispatchEvent(new Event("pointerdown")); button.dispatchEvent(new Event("pointerup")); button.click(1); advance(1000);
  interaction.mantener.empezar(); interaction.mantener.soltar(); advance(1000);
  assert.equal(used.length, 3);
  for (const start of [() => button.click(0), () => button.dispatchEvent(new Event("pointerdown")), interaction.mantener.empezar]) {
    const before: number = used.length;
    start(); advance(999); assert.equal(used.length, before);
    advance(1); advance(1000); assert.equal(used.length, before + 1);
  }
}));
