import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargarAventura } from "../features/misiones/formato.ts";
import { aceptar, nuevoProgreso, registrar } from "../features/misiones/maquina.ts";
import { CLAVES_QA } from "../packages/server/src/qa-aventura.ts";

for (const idioma of ["es", "en"]) test(`Map places: a guide offers a playable route through the range (${idioma})`, () => {
  const base = "plantillas/qa-range/aventura/";
  const puntos = JSON.parse(readFileSync(base + "ficha.json", "utf8")).mapa.puntos as { nombre: Record<string, string>; x: number; z: number }[];
  const archivo = (tipo: string, id: string) => {
    const ruta = (idioma === "es" ? `idiomas/es.${tipo}.` : `${tipo}/`) + id + ".json";
    const texto = readFileSync(base + ruta, "utf8");
    assert.equal(texto, readFileSync("tools/plantilla-qa-range-demo/aventura/" + ruta, "utf8"));
    return { fichero: id + ".json", texto };
  };
  const id = "listas-sitios", guia = "guide-map";
  const { aventura, issues } = cargarAventura({ misiones: [archivo("misiones", id)], pnj: [archivo("pnj", guia)], cosas: [] });
  assert.deepEqual(issues, []);
  assert.ok(CLAVES_QA.includes(id));
  const accion = aventura.pnjs.get(guia)!.dialogo.nodos.oferta.opciones[0].accion;
  assert.deepEqual(accion, { tipo: "dar_mision", mision: id });
  const p = nuevoProgreso(), m = aventura.misiones.get(id)!;
  assert.ok(aceptar(p, m, aventura).ok);
  assert.equal(m.pasos.length, 3);
  for (const paso of m.pasos) {
    assert.ok(paso.tipo === "llega_a");
    const destino = puntos.find(q => q.nombre[idioma] === paso.lugar);
    assert.ok(destino);
    registrar(p, aventura, { tipo: "llega", x: destino.x, z: destino.z });
  }
  assert.deepEqual(p.hechas, [id]);
});
