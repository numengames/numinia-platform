import { test } from "node:test";
import assert from "node:assert/strict";
import { crearAjustes, crearCapacidades, leerNavegador, enlazarIdioma, ID_IDIOMA } from "../packages/client/src/ajustes.ts";
import { AJUSTE_IDIOMA, browserLanguageSetting } from "../packages/client/src/ajustes-motor.ts";
import type { NavegadorIdioma } from "../packages/client/src/idioma.ts";

function start(browser?: NavegadorIdioma, storage = new Map<string, string>()) {
  const settings = crearAjustes({
    capacidades: crearCapacidades(leerNavegador()),
    guardado: { leer: key => storage.get(key) ?? null, escribir: (key, value) => { storage.set(key, value); } },
  });
  const page = { documentElement: { lang: "" } };
  assert.deepEqual(settings.declarar([browserLanguageSetting(browser)]), []);
  enlazarIdioma(settings, page);
  settings.aplicarTodo();
  return { settings, page: page.documentElement, storage };
}

test("first use follows the first supported browser language without saving a choice", () => {
  for (const [browser, expected] of [
    [{ language: "es-ES" }, "es"], [{ language: "en" }, "en"],
    [{ languages: ["fr", "es-MX", "en"] }, "es"], [{ language: "fr" }, "en"], [undefined, "en"],
  ] as const) {
    const { settings, page, storage } = start(browser);
    assert.equal(page.lang, expected);
    assert.equal(settings.lista()[0].elegido, false);
    assert.equal(settings.lista()[0].forzado, false);
    assert.equal(storage.size, 0);
  }
  assert.equal(AJUSTE_IDIOMA.defecto, "en");
});

test("choosing the default survives a browser change until reset", () => {
  const first = start({ language: "en" });
  assert.ok(first.settings.set(ID_IDIOMA, "en").ok);
  const browser = { language: "es-ES" };
  const { settings, page, storage } = start(browser, first.storage);
  assert.equal(page.lang, "en");
  assert.equal(settings.lista()[0].elegido, true);
  settings.restablecer(ID_IDIOMA);
  assert.equal(page.lang, "es");
  assert.equal(start(browser, storage).settings.lista()[0].elegido, false);
});

test("a forced language wins for one session without replacing the saved choice", () => {
  const browser = { language: "en" };
  const { settings, page, storage } = start(browser);
  assert.ok(settings.set(ID_IDIOMA, "es").ok);
  assert.ok(settings.forzar(ID_IDIOMA, "en").ok);
  settings.aplicarTodo();
  assert.equal(page.lang, "en");
  assert.equal(settings.lista()[0].forzado, true);
  assert.equal(start(browser, storage).page.lang, "es");
});
