// MIS-293: funciones-motor.json (numinia-engine/catalogo@1) lists every features/<folder>/ with the way a person reaches it (`entrada`) and every
// world template; every feature.ts must declare `entrada`, and tools/publicar-version.sh attaches the file to the release.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { FORMATO, catalogo, funciones, plantillas } from "../tools/funciones-motor.ts";
import { teclas } from "../apps/plaza/teclas.ts";
import { ENTRADAS, ENTRADA_DONDE_MAX, defineFeature } from "../packages/feature/src/index.ts";
import { carpeta } from "./util/tmp.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const carpetas = readdirSync(join(RAIZ, "features"), { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(RAIZ, "features", d.name, "feature.ts"))).map((d) => d.name).sort();

test("every features/*/feature.ts declares `entrada:` in its source (the check `grep -L \"entrada:\"` prints nothing)", () => {
  assert.ok(carpetas.length > 0);
  const sin = carpetas.filter((c) => !/^\s+entrada:\s*\{/m.test(readFileSync(join(RAIZ, "features", c, "feature.ts"), "utf8")));
  assert.deepEqual(sin, [], `features without \`entrada\`: ${sin.join(", ")} — declare how a person reaches them (interruptor | menu | construir | fichero | ninguna)`);
});

test("every feature the engine declares has a valid `entrada`, and the catalogue has one entry per folder", async () => {
  const fs = await funciones(RAIZ);
  assert.deepEqual([...new Set(fs.map((f) => f.carpeta))], carpetas, "one entry at least per folder, none missing");
  assert.equal(new Set(fs.map((f) => f.id)).size, fs.length, "ids are unique");
  for (const f of fs) {
    assert.ok(f.entrada, `${f.id}: no entrada`);
    assert.ok((ENTRADAS as readonly string[]).includes(f.entrada.via), `${f.id}: entrada.via '${f.entrada.via}'`);
    if (f.entrada.via === "ninguna") assert.equal(f.entrada.donde, undefined, `${f.id}: ninguna has no place`);
    else assert.ok(f.entrada.donde && f.entrada.donde.length <= ENTRADA_DONDE_MAX, `${f.id}: say where (menu, panel or file)`);
    assert.ok(f.describe.length > 0 && ["base", "mejorado", "frontera"].includes(f.level), `${f.id}: describe and level`);
  }
  assert.ok(fs.some((f) => f.carpeta === "misiones" && f.id === "pnj") && fs.some((f) => f.id === "misiones"), "a folder that exports two features lists both");
});

test("a feature without `entrada` is how the test above fails: defineFeature accepts it, a wrong one is refused with its path", () => {
  const base = { id: "prueba", version: 1, describe: "x" };
  assert.equal(defineFeature(base).entrada, undefined, "absent stays absent (the repo-wide test is what demands it)");
  assert.deepEqual(defineFeature({ ...base, entrada: { via: "menu", donde: "Settings" } }).issues, []);
  assert.deepEqual(defineFeature({ ...base, entrada: { via: "ninguna" } }).issues, []);
  for (const mala of [{ via: "teclado" }, { via: "ninguna", donde: "x" }, { via: "menu", donde: "" }, { via: "menu", donde: "x".repeat(ENTRADA_DONDE_MAX + 1) }, null]) {
    const r = defineFeature({ ...base, entrada: mala as never });
    assert.ok(r.issues.some((i) => i.path.startsWith("prueba.entrada")), JSON.stringify(mala));
  }
});

test("the generator reports a missing `entrada` as null (synthetic mini repo)", async () => {
  const raiz = carpeta("catalogo-");
  mkdirSync(join(raiz, "features/uno"), { recursive: true });
  const ruta = join(RAIZ, "packages/feature/src/index.ts");
  writeFileSync(join(raiz, "features/uno/feature.ts"), `import { defineFeature } from ${JSON.stringify(ruta)};\nexport const uno = defineFeature({ id: "uno", version: 1, describe: "Una." });\n`);
  const fs = await funciones(raiz);
  assert.deepEqual(fs.map((f) => [f.id, f.entrada]), [["uno", null]]);
});

test("plantillas: one entry per installed folder of plantillas/, with the name and descripcion of its ficha.json; taller and hermes are there", () => {
  const ps = plantillas(RAIZ);
  assert.deepEqual(ps.map((p) => p.carpeta), readdirSync(join(RAIZ, "plantillas"), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "qa-range").map((d) => d.name).sort());
  for (const c of ["taller", "hermes"]) {
    const p = ps.find((x) => x.carpeta === c);
    assert.ok(p, `${c} is listed`);
    const ficha = JSON.parse(readFileSync(join(RAIZ, "plantillas", c, "aventura/ficha.json"), "utf8"));
    assert.equal(p.nombre, ficha.nombre);
    assert.equal(p.descripcion, ficha.descripcion);
    assert.ok(p.descripcion && p.descripcion.length > 10);
  }
});

test("the CLI writes the file: same bytes twice, catalogo@1, and publicar-version.sh attaches it to the release", async () => {
  const dir = carpeta("fm-"), a = join(dir, "a.json"), b = join(dir, "b.json");
  for (const f of [a, b]) { const r = spawnSync("node", ["tools/funciones-motor.ts", f], { cwd: RAIZ, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); }
  assert.equal(readFileSync(a, "utf8"), readFileSync(b, "utf8"), "reproducible: no date, sorted");
  const c = JSON.parse(readFileSync(a, "utf8"));
  assert.equal(c.formato, FORMATO);
  assert.equal(FORMATO, "numinia-engine/catalogo@1");
  assert.deepEqual(Object.keys(c), ["formato", "funciones", "plantillas"]);
  assert.deepEqual(c, JSON.parse(JSON.stringify(await catalogo(RAIZ))), "the file is the generator's output");
  const sh = readFileSync(join(RAIZ, "tools/publicar-version.sh"), "utf8");
  assert.match(sh, /node tools\/funciones-motor\.ts "\$dir\/funciones-motor\.json"/, "the file is generated into the release folder");
  assert.match(sh, /sha256sum instalar-motor\.sh imagen\.json novedades\.json funciones-motor\.json/, "it is in SHA256SUMS");
  assert.match(sh, /"\$dir\/funciones-motor\.json" \$\(for/, "it is attached to the release");
});

test("every `donde` names what is on screen: each label exists as a text of the page, each key is its action's default, each file is one a world is read from", async () => {
  const leerTodo = (dir: string): string => readdirSync(join(RAIZ, dir), { withFileTypes: true }).map((d) => (d.isDirectory() ? leerTodo(join(dir, d.name)) : /\.ts$/.test(d.name) ? readFileSync(join(RAIZ, dir, d.name), "utf8") : "")).join("\n");
  const codigo = ["apps/plaza", "packages/render/src", "packages/client/src", "features"].map(leerTodo).join("\n").replace(/^\s+entrada: \{.*$/gm, ""); // a declaration never proves itself
  const SIN_ROTULO = new Set(["Action bar"]);        // a place of the screen, not a text on it
  const TECLA_DE: Record<string, string> = { You: "ficha", People: "gente", Bag: "bolsa", Adventures: "misiones", Settings: "menu", Chat: "chat", Direct: "director", "Gestures wheel": "gestos", Dash: "impulso" };
  const mal: string[] = [];
  for (const f of await funciones(RAIZ)) {
    if (!f.entrada?.donde) continue;
    if (f.entrada.via === "fichero") { if (!codigo.includes(f.entrada.donde.replace(/^aventura\//, "").replace(/\/$/, ""))) mal.push(`${f.id}: no code reads ${f.entrada.donde}`); continue; }
    for (const trozo of f.entrada.donde.split(" › ")) {
      const m = /^(.*?)(?: \((\w+)\))?$/.exec(trozo)!, rotulo = m[1];
      if (!SIN_ROTULO.has(rotulo) && !codigo.includes(`"${rotulo}"`) && !(rotulo.startsWith("/") && codigo.includes(`${rotulo} `))) mal.push(`${f.id}: «${rotulo}» is not a text of the page`);
      if (m[2] && teclas.etiqueta(TECLA_DE[rotulo] ?? "") !== m[2]) mal.push(`${f.id}: «${rotulo}» is not on key ${m[2]}`);
    }
  }
  assert.deepEqual(mal, [], "a renamed button or a moved panel must be renamed in the feature's `entrada` too");
});


// Two windows (apps/plaza/entorno-ventana.ts): «Environment» keeps nature and settings, «Features» the on/off pieces. Which label is drawn
// in which one is read from the code that draws it, so a switch that moves window fails here until its `donde` follows.
const fuente = (ruta: string): string => readFileSync(join(RAIZ, ruta), "utf8");
const rotulos = (texto: string, re: RegExp): string[] => [...texto.matchAll(re)].map((m) => m[1]);
function ventanas(): Map<string, Set<string>> {
  const nombre = (id: string): string => rotulos(fuente("apps/plaza/entorno-ventana.ts"), new RegExp(`id: "${id}", titulo: \\(\\) => tx\\("([^"]+)"`, "g"))[0];
  const main = fuente("apps/plaza/montar-piezas.ts"), desde = main.indexOf("montarFuncionalidades("), hasta = main.indexOf("montarEntorno(");
  assert.ok(desde > 0 && hasta > desde, "montar-piezas.ts mounts «Features» and then «Environment»");
  const ETIQUETA = /get etiqueta\(\) \{ return tx\("([^"]+)"/g;
  const features = [...rotulos(main.slice(desde, hasta), ETIQUETA), ...rotulos(fuente("apps/plaza/capsulas-fila.ts"), ETIQUETA),
    ...rotulos(fuente("features/funciones/frases.en.ts"), /"(?:grupo|funcion\.[\w-]+)": "([^"]+)"/g)];
  const environment = [...rotulos(fuente("apps/plaza/entorno.ts"), /(?:ligar\((?:natTexto|baseTexto), "textContent", |titulo\("h[23]", \(\) => tx\()"([^"]+)"/g),
    ...rotulos(fuente("apps/plaza/ficha-mundo.ts"), /ligar\(h, "textContent", "([^"]+)"/g)];
  return new Map([[nombre("entorno-mundo"), new Set(environment)], [nombre("funcionalidades-mundo"), new Set(features)]]);
}
/** Why a `donde` sends the person to the wrong window, or null. */
function malUbicado(entrada: { via: string; donde?: string }, mapa: Map<string, Set<string>>): string | null {
  const [ventana, rotulo] = (entrada.donde ?? "").split(" › ");
  const aqui = mapa.get(ventana);
  if (!aqui) return entrada.via === "interruptor" ? `a switch is in one of the windows ${[...mapa.keys()].join(" | ")}, not «${entrada.donde}»` : null;
  if (rotulo === undefined) return entrada.via === "interruptor" ? `say which switch of «${ventana}»` : null;
  return aqui.has(rotulo) ? null : `«${rotulo}» is not in the «${ventana}» window`;
}

test("every `donde` names the window that draws it: a switch in the wrong window fails", async () => {
  const mapa = ventanas();
  assert.deepEqual([...mapa.keys()], ["Environment", "Features"]);
  assert.match(malUbicado({ via: "interruptor", donde: "Environment › Dice" }, mapa) ?? "", /not in the «Environment» window/);
  assert.match(malUbicado({ via: "interruptor", donde: "Features › Nature" }, mapa) ?? "", /not in the «Features» window/);
  assert.match(malUbicado({ via: "interruptor", donde: "Settings (O) › Dice" }, mapa) ?? "", /one of the windows/);
  assert.equal(malUbicado({ via: "interruptor", donde: "Features › Dice" }, mapa), null);
  const mal = (await funciones(RAIZ)).flatMap((f) => { const por = f.entrada && malUbicado(f.entrada, mapa); return por ? [`${f.id}: ${por}`] : []; });
  assert.deepEqual(mal, []);
});
