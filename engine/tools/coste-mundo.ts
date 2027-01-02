// coste-mundo (A04-M7): what a world folder costs to draw, without a browser and without writing anything.
//   npm run coste -- <world folder> [--nivel A|B|C|D]      (default C, a mid phone)
// Same format as the page's `view.coste()` (packages/render/src/coste.ts). Only the placed things (datos/objetos) are
// read; what only drawing tells (draw calls) is «no medido».
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { medidasImagen } from "../packages/net/src/ficheros.ts";
import { informar, type InformeCoste, type Nivel, type Pieza, type Texto } from "../packages/render/src/coste.ts";
import { leerFoto, repetirDiario, type Plegado } from "../packages/server/src/datos.ts";
import { carpetaMundo } from "../packages/server/src/mundo-carpeta.ts";
import { medirModelo } from "../packages/server/src/presupuesto-glb.ts";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));

export function costeDeCarpeta(raiz: string, nivel: Nivel): InformeCoste {
  const c = carpetaMundo(raiz);
  if (![c.datos, c.aventura, c.entorno, c.manifiesto].some((p) => existsSync(p))) throw new Error(`there is no world in ${c.raiz} (no datos/, aventura/, entorno/ or mundo.json)`);
  const m: Plegado = { version: 0, state: new Map(), store: new Map() };
  const foto = join(c.datos, "objetos.json"), diario = join(c.datos, "objetos.jsonl");
  if (existsSync(foto)) leerFoto(readFileSync(foto, "utf8"), m);
  if (existsSync(diario)) repetirDiario(readFileSync(diario, "utf8"), m);
  const casa = new Map<string, string>((JSON.parse(readFileSync(join(RAIZ, "features/objetos/biblioteca.json"), "utf8")).modelos as { modelo: string; fichero: string }[]).map((x) => [x.modelo, join(RAIZ, x.fichero)]));

  // one row per file: the page loads it once, its copies share the textures and add their triangles
  const filas = new Map<string, Pieza & { triangulos: number; texturaMB: number; porCopia: number }>();
  let sinFichero = 0, sinLeer = 0;
  for (const [id, { value }] of m.state) {
    const tipo = String(value.tipo ?? "modelo"), sha = String(value.modelo ?? ""), ext = String(value.ext || "glb");
    if (tipo !== "modelo" && tipo !== "imagen") { sinLeer++; continue; }
    let fila = filas.get(sha);
    if (!fila) {
      if (!/^[0-9a-f]{64}$/.test(sha) || !/^(glb|png|jpg|webp)$/.test(ext)) { sinFichero++; continue; }
      const ruta = [join(c.activos, `${sha}.${ext}`), casa.get(sha)].find((p) => p !== undefined && existsSync(p));
      if (!ruta) { sinFichero++; continue; }
      const b = readFileSync(ruta);
      let triangulos = 0, texturaMB = 0;
      if (tipo === "modelo") {
        const coste = medirModelo(b);
        if (!coste) { sinFichero++; continue; }
        triangulos = coste.triangulos; texturaMB = coste.texturaMB;
      } else {
        const img = medidasImagen(ext, b);
        if (!img) { sinFichero++; continue; }
        triangulos = 2;
        const px = { A: 2048, B: 1024, C: 512, D: 512 }[nivel], escala = Math.min(1, px / Math.max(img.ancho, img.alto)); // the page shrinks a picture to its tier
        texturaMB = Math.round((img.ancho * img.alto * escala * escala * 4 * 4) / 3 / (1024 * 1024) * 10) / 10;
      }
      const titulo = String(value.nombre ?? "");
      filas.set(sha, (fila = { nombre: `objeto:${id}`, ...(titulo ? { titulo } : {}), categoria: "objetos", copias: 0, llamadas: null, triangulos: 0, texturaMB, porCopia: triangulos }));
    }
    fila.copias!++;
    fila.triangulos += fila.porCopia;
  }
  const piezas = [...filas.values()];
  const triangulos = piezas.reduce((n, p) => n + p.triangulos, 0), texturaMB = Math.round(piezas.reduce((n, p) => n + p.texturaMB, 0) * 10) / 10;
  const notas: Texto[] = [{
    es: "solo las cosas colocadas (datos/objetos), leídas de sus ficheros: los triángulos suman todo lo colocado, se vea o no; las texturas, como vienen en el fichero. No se cuentan personas, personajes ni cosas de la aventura, mapa, terreno, naturaleza, nombres ni sombras",
    en: "placed things only (datos/objetos), read from their files: triangles add up everything placed, seen or not; textures as the file has them. People, the adventure's characters and things, map, terrain, nature, names and shadows are not counted",
  }];
  if (sinFichero) notas.push({ es: `${sinFichero} objetos sin fichero legible: las sumas se quedan cortas`, en: `${sinFichero} objects without a readable file: the sums fall short` });
  if (sinLeer) notas.push({ es: `${sinLeer} objetos de vídeo, sonido o trazo sin contar`, en: `${sinLeer} video, sound or stroke objects not counted` });
  return informar({
    fuente: "carpeta", nivel, notas, piezas,
    total: { llamadas: { valor: null, medida: "no medido" }, triangulos: { valor: triangulos, medida: "de los ficheros" }, texturaMB: { valor: texturaMB, medida: "estimado" } },
    porCategoria: { objetos: { llamadas: null, triangulos, texturaMB } },
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), i = args.indexOf("--nivel");
  const nivel = (i < 0 ? "C" : args.splice(i, 2)[1] ?? "").toUpperCase();
  if (args.length !== 1 || !["A", "B", "C", "D"].includes(nivel)) { console.error("usage: npm run coste -- <world folder> [--nivel A|B|C|D]"); process.exitCode = 2; }
  else {
    try { console.log(JSON.stringify(costeDeCarpeta(args[0], nivel as Nivel), null, 2)); }
    catch (e) { console.error(`coste: ${(e as Error).message}`); process.exitCode = 1; }
  }
}
