// e2e-auxiliar: a module of other legs, not a leg (tools/piernas.mjs).
// Use real range rules on the disposable two-client wire world, never the running range.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export async function probarPasos(a, b, shots, nota) {
  const archivo = new URL("../../plantillas/qa-range/aventura/idiomas/es.entorno.disparadores.json", import.meta.url);
  const reglas = JSON.parse(readFileSync(archivo, "utf8")).disparadores;
  for (const id of ["colour-trip", "colour-lost", "blast-air"]) {
    const r = await a.evaluate(d => globalThis.__numinia.disparadores.crearDisparador(d), reglas.find(d => d.id === id));
    assert.ok(r.ok, r.why);
    await a.waitForFunction(id => globalThis.__numinia.disparadores.lista().some(d => d.id === id), id, { timeout: 5000 });
  }
  const ventana = a.locator("#lista-cable"), buscar = ventana.locator("input[type=search]");
  const abrir = async nombre => {
    await buscar.fill(nombre); await buscar.press("Enter");
    await cadena.waitFor({ timeout: 5000 });
  };
  const cadena = ventana.locator("ol.cable-cadena"), pasos = cadena.locator(":scope > li");
  const tab = async selector => {
    for (let i = 0; i < 30; i++) {
      await a.keyboard.press("Tab");
      if (await ventana.locator(`${selector}:focus`).count()) return;
    }
    throw new Error(`Not reachable by Tab: ${selector}`);
  };
  for (const width of [1440, 390]) {
    await a.keyboard.press("Escape"); await ventana.waitFor({ state: "hidden" });
    await a.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    await a.locator('#dock-cable[aria-expanded="false"]').press("Enter", { timeout: 5000 });
    await buscar.waitFor({ timeout: 5000 });
    const foto = async nombre => {
      if (nombre === "tres") await ventana.locator(".cable-cuando").evaluate(el => el.scrollIntoView({ block: "start" }));
      else await cadena.evaluate(el => el.scrollIntoView({ block: "center" }));
      const medidas = await ventana.evaluate(el => {
        const panel = el.querySelector(".lm-cuerpo");
        const botones = [...el.querySelectorAll(".cable-frase :is(button,input:not([type=checkbox]),select,label.cable-casilla)")].filter(b => b.offsetHeight);
        const luminancia = css => {
          const [r, g, b] = css.match(/\d+/g).map(x => Number(x) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
          return .2126 * r + .7152 * g + .0722 * b;
        };
        const contraste = [...el.querySelectorAll(".cable-cadena .cable-accion")].map(insignia => {
          const estilo = getComputedStyle(insignia);
          return (luminancia(estilo.backgroundColor) + .05) / (luminancia(estilo.color) + .05);
        });
        return { contraste: Math.min(...contraste), ancho: el.offsetWidth, extra: panel.scrollWidth - panel.clientWidth,
          toque: Math.min(...botones.map(b => Math.min(b.offsetHeight, b.offsetWidth))),
          foco: document.activeElement?.dataset.k, frase: el.querySelector("ol").getAttribute("aria-label") };
      });
      nota(`${nombre}-${width}`, medidas);
      if (shots) await a.screenshot({ path: `${shots}/${nombre}-${width}.png` });
      assert.ok(medidas.contraste >= 4.5); assert.equal(medidas.extra, 0); assert.ok(medidas.toque >= 44);
    };
    await abrir("Viaje corto"); assert.equal(await pasos.count(), 1); await foto("una");
    await abrir("Cartel ausente"); assert.equal(await cadena.locator('[data-familia="roto"]').count(), 1);
    await cadena.getByRole("button", { name: "Abrir detalle del paso 1" }).press("Enter"); await foto("rota");
    await abrir("Explosión (aire)"); assert.equal(await pasos.count(), 3);
    assert.deepEqual(await cadena.locator(".cable-tramo").allTextContents(), ["Sin pausa", "Sin pausa"]);
    await foto("tres");
    await tab('[data-k="subir:2"]'); await foto("foco"); await a.keyboard.press("Enter");
    assert.equal(await cadena.locator('[data-k="subir:1"]:focus').count(), 1);
    assert.match(await ventana.locator(".cable-voz").textContent(), /paso 2 de 3/);
    assert.match(await pasos.nth(1).textContent(), /cable-hilos/);
    await tab('[data-k="quitar:1"]'); await a.keyboard.press("Enter");
    assert.equal(await cadena.locator(".cable-borrar-no:focus").count(), 1); await foto("confirmacion");
    await a.keyboard.press("Escape"); assert.equal(await pasos.count(), 3);
    await tab(".cable-otra"); await a.keyboard.press("Enter");
    assert.equal(await cadena.locator('[data-k="accion:3"]:focus').count(), 1);
    await a.keyboard.press("Shift+Tab"); await a.keyboard.press("Enter");
    await a.keyboard.press("Tab"); await a.keyboard.press("Enter");
    assert.equal(await pasos.count(), 3);
    if (width === 390) {
      await tab(".cable-guardar-frase"); await a.keyboard.press("Enter");
      await b.waitForFunction(() => globalThis.__numinia.disparadores.lista().find(d => d.id === "blast-air")?.receptores[1].mision === "cable-hilos", null, { timeout: 5000 });
      // The save is announced when the server's echo repaints the editor: wait for that text, then assert it exactly.
      const dicho = `Cable guardado. ${await cadena.getAttribute("aria-label")}`;
      await ventana.locator(".cable-voz").evaluate((el, t) => new Promise((ok) => { const fin = Date.now() + 5000; const v = () => el.textContent === t || Date.now() > fin ? ok(null) : setTimeout(v, 50); v(); }), dicho);
      assert.equal(await ventana.locator(".cable-voz").textContent(), dicho);
    }
  }

  // The wait before an action, edited for real: a dropdown on every step but the first, saved by the server
  // (seen from the other tab), spoken in the sentence and in the gap between steps, then set back to «sin espera».
  await a.keyboard.press("Escape"); await ventana.waitFor({ state: "hidden" });
  await a.locator('#dock-cable[aria-expanded="false"]').press("Enter", { timeout: 5000 });
  await buscar.waitFor({ timeout: 5000 });
  await abrir("Explosión (aire)");
  const espera = n => pasos.nth(n - 1).locator(`select[aria-label="Espera antes de la acción ${n}"]`);
  const enServidor = p => p.evaluate(() => globalThis.__numinia.disparadores.lista().find(d => d.id === "blast-air").receptores.map(r => r.espera ?? 0));
  const guardar = async esperado => {
    await ventana.locator(".cable-guardar-frase").click();
    await b.waitForFunction(v => JSON.stringify(globalThis.__numinia.disparadores.lista().find(d => d.id === "blast-air").receptores.map(r => r.espera ?? 0)) === v, JSON.stringify(esperado), { timeout: 5000 });
  };
  await cadena.getByRole("button", { name: "Abrir detalle del paso 2" }).press("Enter");
  assert.equal(await espera(1).count(), 0, "the first action never waits");
  assert.deepEqual(await espera(2).locator("option").evaluateAll(os => os.map(o => o.value)), ["0", "1", "2", "3", "5", "10", "15", "30", "60"]);
  assert.equal(await espera(2).inputValue(), "0");
  await espera(2).selectOption("2");
  assert.match(await cadena.getAttribute("aria-label"), /espera 2 s/);
  assert.match(await pasos.nth(1).locator(".cable-tramo").textContent(), /2 s/);
  await guardar([0, 2, 0]);
  assert.deepEqual(await enServidor(a), [0, 2, 0]);
  assert.match(await cadena.getAttribute("aria-label"), /espera 2 s/);
  await a.keyboard.press("Escape"); await ventana.waitFor({ state: "hidden" });
  await a.locator('#dock-cable[aria-expanded="false"]').press("Enter", { timeout: 5000 });
  await buscar.waitFor({ timeout: 5000 });
  await abrir("Explosión (aire)");
  await cadena.getByRole("button", { name: "Abrir detalle del paso 2" }).press("Enter");
  assert.equal(await espera(2).inputValue(), "2", "the saved wait comes back when the rule is reopened");
  await espera(2).selectOption("0");
  await guardar([0, 0, 0]);
  assert.doesNotMatch(await cadena.getAttribute("aria-label"), /espera \d/);
}
