import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargarAventura } from "../features/misiones/formato.ts";
import { aceptar, nodoInicial, nuevoProgreso, registrar } from "../features/misiones/maquina.ts";
import { CLAVES_QA } from "../packages/server/src/qa-aventura.ts";

for (const idioma of ["es", "en"]) test(`Nearby people: the range guide checks each observation in turn (${idioma})`, () => {
  const archivo = (tipo: string, id: string) => {
    const ruta = (idioma === "es" ? `idiomas/es.${tipo}.` : `${tipo}/`) + id + ".json";
    const texto = readFileSync("plantillas/qa-range/aventura/" + ruta, "utf8");
    assert.equal(texto, readFileSync("tools/plantilla-qa-range-demo/aventura/" + ruta, "utf8"));
    return { fichero: id + ".json", texto };
  };
  const id = "listas-gente", guia = "guide-people";
  const { aventura, issues } = cargarAventura({ misiones: [archivo("misiones", id)], pnj: [archivo("pnj", guia)], cosas: [] });
  assert.deepEqual(issues, []);
  assert.ok(CLAVES_QA.includes(id));
  const dialogo = aventura.pnjs.get(guia)!.dialogo;
  assert.deepEqual(dialogo.nodos.oferta.opciones[0].accion, { tipo: "dar_mision", mision: id });
  const p = nuevoProgreso(), m = aventura.misiones.get(id)!;
  assert.ok(aceptar(p, m, aventura).ok);
  assert.equal(m.pasos.length, 3);
  for (const [i, paso] of m.pasos.entries()) {
    assert.equal(paso.tipo, "habla_con");
    assert.deepEqual(registrar(p, aventura, { tipo: "habla", pnj: guia }), []);
    assert.equal(nodoInicial({ dialogo }, p, aventura), paso.id);
    assert.deepEqual(dialogo.nodos[paso.id].opciones[0].accion, { tipo: "avanzar_paso", mision: id });
    assert.equal(registrar(p, aventura, { tipo: "avanzar", pnj: guia, mision: id })[0].paso, i);
  }
  assert.deepEqual(p.hechas, [id]);
});
