// Previous saves (objetos 8, web 3) must load without loss. Older readers must reject new saves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { clientPart, defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ClientPart, Feature, Msg, ServerPart } from "../packages/feature/src/index.ts";
import { FileStorage, leerFoto, repetirDiario, type Plegado } from "../packages/server/src/datos.ts";
import { PASOS, actuales, migrar } from "../packages/cli/src/migrate.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { objetos } from "../features/objetos/feature.ts";
import { crearWeb } from "../features/web/server.ts";
import { crearCliente as clienteWeb } from "../features/web/client.ts";
import { web } from "../features/web/feature.ts";
import { carpeta } from "./util/tmp.ts";

const FIXTURE = "test/fixtures/media-v8", PIEZAS = ["objetos", "web"] as const;
/** Every field the state of `objetos` gained since version 8, with the value that means «as before». */
const NUEVOS: Msg = {
  areaForma: "auto", areaAltura: 3, areaEscucha: "espacial", areaInicio: 0.5, areaBorde: 1,
  superficie: "plana", superficieArco: 0, superficieDestino: "", superficieMalla: "",
  emisorObjeto: "", emisorX: 0, emisorY: 0, emisorZ: 0,
  fuenteVideo: "", salidaVideo: "auto",
};
const VERBOS_NUEVOS = { objetos: ["area", "vincularVideo", "seguirVideos", "mandarVideo", "salidaVideo", "sustituirVideo", "superficie", "emisor"], web: ["compartir", "tomar", "ceder", "navegar"] };
const EVENTOS_NUEVOS = { objetos: ["relojVideo"], web: ["control", "relevo"] };

const plegado = (dir: string, id: string): Plegado => {
  const m: Plegado = { version: 0, state: new Map(), store: new Map() };
  for (const f of readdirSync(dir)) {
    if (f === `${id}.json`) leerFoto(readFileSync(join(dir, f), "utf8"), m);
  }
  repetirDiario(readFileSync(join(dir, `${id}.jsonl`), "utf8"), m);
  return m;
};
const ficheros = (dir: string) => readdirSync(dir).sort().map((f) => [f, readFileSync(join(dir, f))]);
const copia = () => { const dir = carpeta("versiones-media-"); cpSync(FIXTURE, dir, { recursive: true }); return dir; };
const piezas = (): ServerPart[] => [crearObjetos(undefined, [], [], "en"), crearWeb({ dominios: ["sitio.example"], pantallas: [], probar: async () => ({ xfo: null, csp: null }), idioma: "en" })];
const sin = <T>(r: Readonly<Record<string, T>> | undefined, fuera: readonly string[]) => Object.fromEntries(Object.entries(r ?? {}).filter(([k]) => !fuera.includes(k)));

/** Model the previous catalog by removing the additions from the current declaration. */
const anterior = (id: (typeof PIEZAS)[number]): Feature => {
  const f = id === "objetos" ? objetos : web;
  return defineFeature({ ...f, version: id === "objetos" ? 8 : 3, intents: sin(f.intents, VERBOS_NUEVOS[id]), events: sin(f.events, EVENTOS_NUEVOS[id]),
    state: { ...f.state!, fields: sin(f.state!.fields, id === "objetos" ? Object.keys(NUEVOS) : []) } });
};

/** The real pieces over a data folder, checked first as a server does at start-up, with one page inside. */
function mundo(dir: string, partes: ClientPart[] = [clienteObjetos().part as ClientPart, clienteWeb().part as ClientPart], features = piezas()) {
  const disco = new FileStorage(dir), listo = disco.preparar(features);
  assert.ok(listo.ok, JSON.stringify(listo));
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features, storage: disco, activo: () => true, puede: () => true, log: () => {} });
  const t = inst.join(0), s = new ClientSession(t, { features: partes, view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const pump = (n = 6) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  return { disco, s, pump };
}

test("contract: objetos is 11 and web is 4, and the pieces declare exactly what those numbers added", () => {
  assert.equal(objetos.version, 11); assert.equal(web.version, 4);
  const viejo = plegado(FIXTURE, "objetos"), viejaWeb = plegado(FIXTURE, "web");
  assert.equal(viejo.version, 8); assert.equal(viejaWeb.version, 3);
  // a field more or less than these is another shape: raise the version, add its step to PASOS and say it in docs/COMPATIBILIDAD.md
  assert.deepEqual(Object.keys(objetos.state!.fields).sort(), [...Object.keys(viejo.state.get("o1")!.value), ...Object.keys(NUEVOS)].sort());
  assert.deepEqual(Object.keys(web.state!.fields).sort(), Object.keys(viejaWeb.state.get("w1")!.value).sort(), "web keeps the saved shape of version 3");
  for (const id of PIEZAS) {
    const f = id === "objetos" ? objetos : web;
    for (const v of VERBOS_NUEVOS[id]) assert.ok(f.intents![v], `${id} declares ${v}`);
    for (const e of EVENTOS_NUEVOS[id]) assert.ok(f.events![e], `${id} declares the event ${e}`);
    assert.deepEqual(anterior(id).issues, []);
    assert.equal(actuales()[`datos/${id}`], f.version);
    assert.equal(PASOS[`datos/${id}`].length, f.version - 1);
  }
});

test("a world saved by objetos 8 and web 3 loads whole: every old value is the same and the new fields say «as before»", () => {
  const dir = copia(), antes = { objetos: plegado(dir, "objetos"), web: plegado(dir, "web") }, W = mundo(dir);
  const cosas = W.s.features.stateOf("objetos"), pantallas = W.s.features.stateOf("web");
  assert.deepEqual([...cosas.keys()].sort(), ["o1", "o2", "o3"]);
  assert.deepEqual([...pantallas.keys()].sort(), ["w1", "w2"]);
  const cerca = (v: Msg) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "number" ? Math.round(x * 1000) / 1000 + 0 : x])); // the wire keeps steps
  for (const [k, e] of antes.objetos.state) assert.deepEqual(cerca(cosas.get(k)!), { ...e.value, ...NUEVOS }, k);
  for (const [k, e] of antes.web.state) assert.deepEqual(cerca(pantallas.get(k)!), e.value, k);
});

test("migrate leaves the saved things as they were, and a second run changes nothing", async () => {
  const raiz = carpeta("versiones-media-migrar-"), origen = join(raiz, "old");
  mkdirSync(join(origen, "datos"), { recursive: true });
  cpSync(FIXTURE, join(origen, "datos"), { recursive: true });
  const r = await migrar(origen, join(raiz, "new"));
  assert.deepEqual(r.desconocido, []);
  assert.deepEqual(r.cambios, []);
  for (const dir of [origen, join(raiz, "new")]) assert.deepEqual(ficheros(join(dir, "datos")), ficheros(FIXTURE));
  for (const id of PIEZAS) {
    const a = plegado(join(origen, "datos"), id), b = plegado(join(raiz, "new", "datos"), id);
    assert.deepEqual([...b.state], [...a.state], id); assert.deepEqual([...b.store], [...a.store], id);
  }
  assert.deepEqual(await migrar(join(raiz, "new"), join(raiz, "again")), r);
  assert.deepEqual(ficheros(join(raiz, "again", "datos")), ficheros(FIXTURE));
});

test("new saves carry the new versions and fail the older pieces' startup check without changing any files", async () => {
  const dir = copia(), W = mundo(dir);
  assert.ok(W.s.features.send("objetos", "area", { id: "o1", areaForma: "cilindro", areaAltura: 6, areaEscucha: "uniforme", areaInicio: 0.5, areaBorde: 2, radio: 0 }).ok);
  assert.ok(W.s.features.send("web", "quitar", { id: "w2" }).ok);
  W.pump(); await W.disco.flush();
  const guardado = plegado(dir, "objetos");
  assert.equal(guardado.version, 11); assert.equal(plegado(dir, "web").version, 4);
  assert.equal(guardado.state.get("o1")!.value.areaForma, "cilindro");
  const antes = ficheros(dir);
  for (const id of PIEZAS) {
    const vieja = anterior(id);
    const r = await new FileStorage(dir).prepararPorTramos([serverPart(vieja, () => {})]);
    assert.ok(!r.ok); assert.equal(r.issues[0].path, `datos/${id}`);
    assert.match(r.issues[0].message, new RegExp(`versión ${id === "objetos" ? objetos.version : web.version} de la pieza, este motor tiene la ${vieja.version}`));
  }
  assert.deepEqual(ficheros(dir), antes);
  assert.equal(mundo(dir).s.features.stateOf("objetos").get("o1")!.areaForma, "cilindro", "this engine reads it back");
});

test("startup rejects future saves and migrate reports both versions without rewriting the data", async () => {
  for (const id of PIEZAS) {
    const raiz = carpeta("versiones-media-future-"), origen = join(raiz, "world"), dir = join(origen, "datos");
    cpSync(FIXTURE, dir, { recursive: true });
    const f = id === "objetos" ? objetos : web, fichero = join(dir, `${id}.jsonl`);
    writeFileSync(fichero, readFileSync(fichero, "utf8").replaceAll(`"v":${anterior(id).version}`, `"v":${f.version + 1}`));
    const antes = ficheros(dir), r = new FileStorage(dir).preparar(piezas());
    assert.ok(!r.ok); assert.equal(r.issues[0].path, `datos/${id}`);
    assert.match(r.issues[0].message, new RegExp(`versión ${f.version + 1} de la pieza, este motor tiene la ${f.version}`));
    const informe = await migrar(origen, join(raiz, "copy"));
    assert.deepEqual(informe.cambios, []);
    assert.deepEqual(informe.desconocido.map((n) => n.path), [`datos/${id}`]);
    assert.match(informe.desconocido[0].message, new RegExp(`saved by version ${f.version + 1} of the piece, this engine has ${f.version}`));
    assert.deepEqual(ficheros(join(raiz, "copy", "datos")), antes);
    assert.deepEqual(ficheros(dir), antes);
  }
});

test("a page and a server of different numbers say so; the old verbs keep working and a new one is refused before the wire", () => {
  const paginaVieja = mundo(copia(), PIEZAS.map((id) => clientPart(anterior(id), () => {}) as ClientPart));
  for (const [id, a, b] of [["objetos", 8, 11], ["web", 3, 4]] as const) assert.ok(paginaVieja.s.features.warnings.some((w) => w.includes(`'${id}': aquí versión ${a}, en el servidor ${b}`)), id);
  const mueve = { id: "o3", x: 12, y: 1, z: -4, rx: 0, ry: 30, rz: 0, sx: 1, sy: 1, sz: 1, lote: "" };
  assert.ok(paginaVieja.s.features.send("objetos", "mover", mueve).ok); paginaVieja.pump();
  assert.equal(Math.round(Number(paginaVieja.s.features.stateOf("objetos").get("o3")!.x)), 12);

  const servidorViejo = mundo(copia(), undefined, PIEZAS.map((id) => serverPart(anterior(id), () => {})));
  for (const [id, a, b] of [["objetos", 11, 8], ["web", 4, 3]] as const) assert.ok(servidorViejo.s.features.warnings.some((w) => w.includes(`'${id}': aquí versión ${a}, en el servidor ${b}`)), id);
  assert.equal(servidorViejo.s.features.send("objetos", "emisor", { id: "o1", emisor: "invisible", objeto: "" }).ok, false);
  assert.equal(servidorViejo.s.features.send("web", "compartir", { id: "w1", activa: true }).ok, false);
  assert.equal(servidorViejo.s.features.stateOf("objetos").get("o1")!.nombre, "Fuente", "what the old server has is still read");
});