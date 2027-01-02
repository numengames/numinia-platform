import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargarAventura } from "../features/misiones/formato.ts";
import { aceptar, nuevoProgreso, registrar } from "../features/misiones/maquina.ts";
import { aventuraQA, CLAVES_QA } from "../packages/server/src/qa-aventura.ts";
import { criteriosAventuras } from "../apps/plaza/libro-aventuras-lista.ts";
import { consultarLista, inicioLista } from "../apps/plaza/lista-mundo-estado.ts";
import { vistaAventuras } from "../apps/plaza/libro-logica.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

for (const idioma of ["es", "en"] as const) test(`Adventure book: find the route among every judge's steps and complete it (${idioma})`, () => {
  fijarIdioma(idioma);
  const base = "plantillas/qa-range/aventura/", id = "listas-aventuras", guia = "guide-book";
  const archivo = (tipo: string, clave: string) => {
    const ruta = (idioma === "es" ? `idiomas/es.${tipo}.` : `${tipo}/`) + clave + ".json";
    const texto = readFileSync(base + ruta, "utf8");
    assert.equal(texto, readFileSync("tools/plantilla-qa-range-demo/aventura/" + ruta, "utf8"));
    return { fichero: clave + ".json", texto };
  };
  const qa = aventuraQA(idioma);
  const { aventura, issues } = cargarAventura({ misiones: [archivo("misiones", id), ...qa.misiones], pnj: [archivo("pnj", guia), ...qa.pnj], cosas: [] });
  assert.deepEqual(issues, []);
  assert.ok(CLAVES_QA.includes(id));
  assert.deepEqual(aventura.pnjs.get(guia)!.dialogo.nodos.oferta.opciones[0].accion, { tipo: "dar_mision", mision: id });
  const libro = vistaAventuras([...aventura.misiones.values()].map(m => ({ id: m.id, titulo: m.titulo, descripcion: m.descripcion,
    estado: "activa", paso: 0, seguida: false, recompensa: "", pasos: m.pasos.length,
    lista: m.pasos.map((s, n) => ({ n, texto: s.texto, hecho: false, donde: "" })) })), new Set());
  assert.ok(libro.camino.total > 220);
  const e = inicioLista("cuadricula"); e.buscar = idioma === "es" ? "bitacora" : "logbook";
  assert.deepEqual(consultarLista(libro.activas, criteriosAventuras, e).visibles.map(x => x.id), [id]);
  const m = aventura.misiones.get(id)!, p = nuevoProgreso();
  assert.ok(aceptar(p, m, aventura).ok);
  const puntos = JSON.parse(readFileSync(base + "ficha.json", "utf8")).mapa.puntos as { nombre: Record<string, string>; x: number; z: number }[];
  assert.equal(m.pasos.length, 3);
  for (const paso of m.pasos) {
    assert.ok(paso.tipo === "llega_a");
    const destino = puntos.find(q => q.nombre[idioma] === paso.lugar);
    assert.ok(destino);
    registrar(p, aventura, { tipo: "llega", x: destino.x, z: destino.z });
  }
  assert.deepEqual(p.hechas, [id]);
});
