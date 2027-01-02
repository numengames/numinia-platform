import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargarAventura } from "../features/misiones/formato.ts";
import { aceptar, nuevoProgreso, registrar } from "../features/misiones/maquina.ts";
import { CLAVES_QA } from "../packages/server/src/qa-aventura.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };

for (const idioma of ["es", "en"]) test(`The object guide offers a playable builder adventure (${idioma})`, () => {
  const archivo = (tipo: string, id: string) => {
    const ruta = (idioma === "es" ? `idiomas/es.${tipo}.` : `${tipo}/`) + id + ".json";
    const texto = readFileSync("plantillas/qa-range/aventura/" + ruta, "utf8");
    assert.equal(texto, readFileSync("tools/plantilla-qa-range-demo/aventura/" + ruta, "utf8"));
    return { fichero: id + ".json", texto };
  };
  const id = "listas-objetos", guia = "guide-objects";
  const { aventura, issues } = cargarAventura({ misiones: [archivo("misiones", id)], pnj: [archivo("pnj", guia)], cosas: [] });
  assert.deepEqual(issues, []); assert.ok(CLAVES_QA.includes(id));
  assert.deepEqual(aventura.pnjs.get(guia)!.dialogo.nodos.oferta.opciones[0].accion, { tipo: "dar_mision", mision: id });
  const p = nuevoProgreso(), m = aventura.misiones.get(id)!;
  assert.ok(aceptar(p, m, aventura).ok);
  assert.equal(m.pasos.length, 3);
  registrar(p, aventura, { tipo: "hace", accion: "abre_biblioteca" });
  registrar(p, aventura, { tipo: "hace", accion: "coloca", modelo: biblioteca.modelos.find(m => m.id === "bloque")!.modelo });
  registrar(p, aventura, { tipo: "hace", accion: "gira" });
  assert.deepEqual(p.hechas, []);
  registrar(p, aventura, { tipo: "hace", accion: "coloca", modelo: biblioteca.modelos.find(m => m.id === "farolillo")!.modelo });
  registrar(p, aventura, { tipo: "hace", accion: "gira" });
  assert.deepEqual(p.hechas, [id]);
});
