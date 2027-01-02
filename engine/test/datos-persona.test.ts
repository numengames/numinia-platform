// A05-M5: a person takes, or erases, everything a world keeps about them. One test per acceptance criterion, over the real
// server with every feature it ships: what each one keeps is read from its own declaration, so a new one is covered as it comes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { webSocketClient } from "../packages/net/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { defineFeature, ServerRuntime, serverPart } from "../packages/feature/src/index.ts";
import type { Feature } from "../packages/feature/src/index.ts";
import { agenteDe, emitir, today } from "../packages/instance/src/identidad.ts";
import { signer } from "../packages/server/src/secret.ts";
import { startServer } from "../packages/server/src/server.ts";
import { condicionesFeature } from "../packages/server/src/condiciones-puerta.ts";
import { qaAuto } from "../packages/server/src/qa-auto.ts";
import { marcaDe, rolesFeature } from "../packages/server/src/roles-mundo.ts";
import { crearCliente } from "../features/chat/client.ts";
import funciones from "../features/servidor.ts";
import { carpeta } from "./util/tmp.ts";

const SECRETO = "una-clave-de-prueba-larga", ADMIN = "codigo-de-administracion-largo";
const ANA = "anaanaanaana", BEA = "beabeabeabea", JEFA = "jefajefajefa", LEO = "leoleoleoleo";
const SHA = "a".repeat(64), AYER = "2026-12-22T10:00:00.000Z";
const todas: Feature[] = [...funciones.map((p) => p.feature), rolesFeature, condicionesFeature, qaAuto];
const conStore = todas.filter((f) => f.store);

const bien = (id: string, dueno: string) => ({ id, recibo: "nb1.x", dueno, objeto: "concha", nombre: "Concha", descripcion: "", modelo: "", licencia: "", mundo: "local", mision: "m", instante: AYER });
const firma = (autor: string) => ({ autor, nombre: `N-${autor}`, cuando: AYER });
/** Entries whose person is inside the value. A feature that declares such a pattern must have its example here. */
const DENTRO: Record<string, Record<string, unknown>> = {
  bienes: { [`b:${"1".repeat(24)}`]: bien("1".repeat(24), ANA), [`b:${"2".repeat(24)}`]: bien("2".repeat(24), BEA), [`f:${"3".repeat(24)}`]: { ...bien("3".repeat(24), ANA), ajeno: true }, [`d:${ANA}`]: [`b:${"1".repeat(24)}`, `f:${"3".repeat(24)}`], [`d:${BEA}`]: [`b:${"2".repeat(24)}`], i: 1 },
  disparadores: { "a:c1": { autor: ANA, cuando: AYER }, "a:c2": { autor: BEA, cuando: AYER } },
  elementos: { "a:e1": firma(ANA), "a:e2": firma(BEA), siguiente: 3 },
  espacios: { "e:casa": { d: ANA, dn: "N-ana", nom: "Casa", inv: [[BEA, "N-bea"]], c: [{ n: 1, t: "silla", x: 0, z: 0, y: 0, s: 0 }], sig: 2 }, "e:taller": { d: BEA, dn: "N-bea", nom: "Taller", inv: [[ANA, "N-ana"], [LEO, "N-leo"]], c: [], sig: 1 } },
  misiones: { [`c:${"larga".repeat(8)}:${ANA.slice(0, 5)}`]: { jugador: ANA, nombre: "N-ana" }, [`c:m1:${BEA}`]: { jugador: BEA, nombre: "N-bea" } },
  objetos: { "a:o1": firma(ANA), "a:o2": firma(BEA), siguiente: 3, sembrado: true },
  sucesos: { "p:feria:0": [`g:${ANA}`, `g:${BEA}`], "d:feria": { vez: 1, cosa: "concha", cuanto: 1, paginas: 1 }, "d:feria:0": [`g:${ANA}`, `g:${BEA}`] },
  web: { "q:w1": ANA, "q:w2": BEA, "d:x": "numinia.org" },
  roles: {
    [`m:${ANA}`]: ["moderacion"], [`n:${ANA}`]: "N-ana", [`ap:${ANA}`]: { x: 1, y: 0, z: 1 }, [`b:${ANA}`]: [BEA], [`b:${BEA}`]: [ANA], [`veto:${LEO}`]: { nombre: "N-leo", motivo: "ruido", por: ANA, cuando: AYER },
    denuncias: [{ de: ANA, deNombre: "N-ana", a: BEA, aNombre: "N-bea", motivo: "uno", cuando: AYER }, { de: BEA, deNombre: "N-bea", a: ANA, aNombre: "N-ana", motivo: "dos", cuando: AYER }],
  },
};
/** What those entries hang from: without its screen, the signature of a link is dropped at start. */
const enlace = { url: "https://numinia.org/", titulo: "T", texto: "", x: 0, y: 1.6, z: 0, ry: 0, ancho: 3.2, alto: 1.8, marco: "si", fichero: false, inicio: "", en: "" };
const ESTADO: Record<string, unknown[]> = { web: [["w1", { value: enlace }], ["w2", { value: enlace }]] };
/** Every key a declaration gives to one person, for that person. */
const suyas = (f: Feature, id: string): string[] => (f.store!.personas || []).filter((p) => p.includes("<id>") && !p.startsWith("veto:")).map((p) => p.replace("<id>", id).replaceAll("*", "x1"));

/** A world folder with data of Ana and Bea in every feature that keeps people: half in the snapshot, all of it in the journal too. */
function mundo(roles: Record<string, unknown> = {}): string {
  const dir = carpeta("persona-");
  mkdirSync(join(dir, "activos"));
  for (const f of conStore) {
    if (!f.store!.personas) continue;
    const datos: Record<string, unknown> = { ...(f.id === "roles" ? {} : Object.fromEntries([ANA, BEA].flatMap((id) => suyas(f, id).map((k) => [k, { dato: 1 }])))), ...DENTRO[f.id], ...(f.id === "roles" ? roles : {}) };
    writeFileSync(join(dir, `${f.id}.json`), JSON.stringify({ schema: "numinia-engine/datos@1", feature: f.id, version: f.version, savedAt: AYER, state: ESTADO[f.id] ?? [], store: Object.entries(datos).slice(0, 2) }));
    writeFileSync(join(dir, `${f.id}.jsonl`), Object.entries(datos).map(([key, value]) => JSON.stringify({ t: AYER, v: f.version, op: "k", key, value }) + "\n").join(""));
  }
  writeFileSync(join(dir, "sesion.jsonl"), [ANA, BEA].map((key) => JSON.stringify({ t: AYER, v: 1, op: "k", key, value: { x: 65536, y: 0, z: 65536, t: Date.now() } }) + "\n").join(""));
  writeFileSync(join(dir, "activos", `${SHA}.glb`), "x");
  writeFileSync(join(dir, "activos", "subidas.jsonl"), [ANA, BEA].map((quien) => JSON.stringify({ cuando: AYER, sha256: SHA, tipo: "glb", bytes: 1, quien, nombre: `N-${quien}`, fichero: `${quien}.glb` }) + "\n").join(""));
  return dir;
}
const arrancar = (dir: string, log: string[] = []) => startServer({ idioma: "es", port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, admin: ADMIN, qa: true, condicionesPuerta: false, datos: dir, subidas: join(dir, "activos"), features: funciones, log: (l) => log.push(l) });
type Srv = Awaited<ReturnType<typeof arrancar>>;
const hasta = async (f: () => boolean, que: string) => { for (let i = 0; i < 500 && !f(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(f(), que); };
const dentro = (srv: Srv, id: string) => srv.inst.conns.filter((c) => c.who?.id === id);
/** Somebody at their page: says an order in the chat and gets the new lines it answers. */
async function entra(srv: Srv, id: string) {
  const c = crearCliente(), t = webSocketClient(`ws://127.0.0.1:${srv.port}`);
  const s = new ClientSession(t, { features: [c.part], identity: { load: () => emitir(signer(SECRETO), id, today()), save() {} } });
  await t.opened; await hasta(() => !!s.who, `${id} is in`);
  const avisos = () => c.chat.lineas.filter((l) => l.tipo === "aviso").map((l) => l.texto);
  const orden = async (texto: string, espera: RegExp) => {
    await new Promise((r) => setTimeout(r, 1100)); // the chat's pace
    const n = avisos().length;
    assert.deepEqual(c.chat.decir(texto), { ok: true });
    await hasta(() => avisos().slice(n).some((x) => espera.test(x)), `${texto} → ${espera}; heard: ${avisos().slice(n).join(" | ")}`);
    return avisos().slice(n).find((x) => espera.test(x))!;
  };
  return { t, s, orden, avisos };
}
const bajar = async (srv: Srv, aviso: string) => (await fetch(`http://127.0.0.1:${srv.port}${/\/mis-datos\/[\w-]{32}(?= )/.exec(aviso)![0]}`)).json() as Promise<any>;
/** Files under the folder that name `id`. */
const nombran = (dir: string, id: string) => (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.jsonl?/.test(f) && readFileSync(join(dir, f), "utf8").includes(id));
const guardadoDe = (dir: string, f: string) => new Map<string, any>(JSON.parse(readFileSync(join(dir, `${f}.json`), "utf8")).store);

test("1 · every store says what it keeps about people; one that does not is not loaded, and the error says what to write", () => {
  for (const f of conStore) assert.deepEqual(f.issues, [], f.id);
  const base = { version: 1, describe: "Prueba." }, log: string[] = [], corren: string[] = [];
  const muda = defineFeature({ ...base, id: "muda", store: { describe: "Algo." } as never });
  const mala = defineFeature({ ...base, id: "mala", store: { describe: "Algo.", personas: ["p:<quien>"] } });
  const nada = defineFeature({ ...base, id: "nada", store: { describe: "Algo.", personas: false } });
  const calla = defineFeature({ ...base, id: "calla", store: { describe: "Algo.", personas: ["a:*"] } });
  new ServerRuntime([muda, mala, nada, calla].map((f) => serverPart(f, () => { corren.push(f.id); })), { log: (l: string) => { log.push(l); } } as never);
  assert.deepEqual(corren, ["nada", "calla"]);
  assert.match(log.join("\n"), /'muda' no se carga: muda\.store\.personas: declare what this store keeps about each person: personas: \["p:<id>"\].*personas: false/);
  assert.match(log.join("\n"), /'mala' no se carga: .*'p:<quien>' is not a key pattern/);
  assert.match(log.join("\n"), /'calla': personas names people inside values \(a:\*\).*api\.onPersona/);
});

test("2, 3 and 6 · who runs the world exports and erases somebody; then no file names them, and what they built stays unsigned", async () => {
  for (const f of conStore) if (f.store!.personas && f.store!.personas.some((p) => !p.includes("<id>"))) assert.ok(DENTRO[f.id], `${f.id}: give an example of its entries in DENTRO`);
  const dir = mundo(), log: string[] = [];
  let srv = await arrancar(dir, log);
  try {
    assert.deepEqual(log.filter((l) => /onPersona|no se carga/.test(l)), []);
    const jefa = await entra(srv, JEFA), leo = await entra(srv, BEA);
    // 6: nobody else's, without ruling the world; and an AI, never (not even its own)
    await leo.orden(`/datos-de ${ANA}`, /No tienes permiso/);
    await leo.orden(`/borrar-datos-de ${ANA} sí`, /No tienes permiso/);
    const c = dentro(srv, BEA)[0], who = c.who;
    c.who = agenteDe("robot", "Robot");
    for (const o of ["/mis-datos", "/borrar-mis-datos sí", `/datos-de ${ANA}`, `/borrar-datos-de ${ANA} sí`]) await leo.orden(o, /una IA no puede darlas/);
    c.who = who;
    await jefa.orden(`/dueño ${ADMIN}`, /Ya eres dueño/);
    // 2: the JSON has it all
    const d = await bajar(srv, await jefa.orden(`/datos-de ${ANA}`, /mis-datos\//));
    assert.equal(d.persona, ANA);
    for (const f of conStore) if (f.store!.personas) {
      assert.ok(d.piezas[f.id], `the export has ${f.id}`);
      if (f.id !== "roles") for (const k of suyas(f, ANA)) assert.ok(k in d.piezas[f.id], `${f.id} ${k}`);
    }
    assert.ok(d.sitio); assert.equal(d.subidas.length, 1);
    assert.deepEqual(d.piezas.roles.denunciasRecibidas, [{ motivo: "dos", cuando: AYER }], "never who reported");
    assert.ok(!JSON.stringify(d.piezas.espacios["e:taller"]).includes(LEO), "never her neighbours on a list");
    // erase: asks first, then does it
    await jefa.orden(`/borrar-datos-de ${ANA}`, /Para seguir.* sí/);
    assert.ok(nombran(dir, ANA).length > 10, "asking erases nothing");
    await jefa.orden(`/borrar-datos-de ${ANA} sí`, /Borrado\. \/ Erased\.$/);
    assert.deepEqual(nombran(dir, ANA), []);
  } finally { await srv.close(); }
  assert.deepEqual(nombran(dir, ANA), []);
  srv = await arrancar(dir); await srv.close();
  assert.deepEqual(nombran(dir, ANA), [], "nor after a restart");
  // what is not hers is still there
  assert.deepEqual(guardadoDe(dir, "objetos").get("a:o1"), { autor: null, nombre: null, cuando: AYER });
  assert.deepEqual(guardadoDe(dir, "objetos").get("a:o2"), firma(BEA));
  const casa = guardadoDe(dir, "espacios").get("e:casa");
  assert.deepEqual([casa.d, casa.dn, casa.inv, casa.c.length], ["", "", [], 1]);
  assert.deepEqual(guardadoDe(dir, "espacios").get("e:taller").inv, [[LEO, "N-leo"]]);
  assert.deepEqual(guardadoDe(dir, "sucesos").get("d:feria:0"), [`g:${BEA}`]);
  assert.ok(guardadoDe(dir, "bienes").has(`b:${"2".repeat(24)}`));
  for (const f of conStore) if (f.store!.personas && f.id !== "roles") for (const k of suyas(f, BEA)) assert.ok(guardadoDe(dir, f.id).has(k), `Bea keeps ${f.id} ${k}`);
  const subidas = readFileSync(join(dir, "activos", "subidas.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(subidas[0], { cuando: AYER, sha256: SHA, tipo: "glb", bytes: 1 });
  assert.equal(subidas[1].quien, BEA);
  assert.ok(readdirSync(join(dir, "activos")).includes(`${SHA}.glb`));
});

test("2 · anybody takes their own from inside, and erases it only after saying yes; they leave and it is gone", async () => {
  const dir = mundo(), srv = await arrancar(dir);
  try {
    const ana = await entra(srv, ANA);
    const aviso = await ana.orden("/mis-datos", /mis-datos\//);
    assert.ok(Buffer.byteLength(aviso) <= 300);
    assert.equal((await bajar(srv, aviso)).persona, ANA);
    assert.equal((await fetch(`http://127.0.0.1:${srv.port}/mis-datos/otro`)).status, 404);
    await ana.orden("/borrar-mis-datos", /Para seguir.*\/borrar-mis-datos sí/);
    assert.equal(dentro(srv, ANA).length, 1);
    await ana.orden("/borrar-mis-datos sí", /se están borrando/);
    await hasta(() => !nombran(dir, ANA).length, "erased");
    assert.equal(dentro(srv, ANA).length, 0);
    assert.ok(nombran(dir, BEA).length > 10, "Bea's stays");
    await srv.datos!.flush();
  } finally { await srv.close(); }
  assert.deepEqual(nombran(dir, ANA), []);
});

test("4 and 5 · an erase cut in the middle ends at the next start; a ban and a silence outlive it as a mark, not an id", async () => {
  const roles = { [`veto:${ANA}`]: { nombre: "N-ana", motivo: "ruido", por: BEA, cuando: AYER }, silencios: [{ id: ANA, hasta: Date.now() + 3_600_000 }], [`borrar:${ANA}`]: AYER };
  // the cut: the mark is on disk and nothing is erased yet, or only some pieces are
  for (const yaBorradas of [[], ["inventario", "objetos", "sucesos"]]) {
    const dir = mundo(roles);
    for (const f of yaBorradas) for (const ext of ["json", "jsonl"]) writeFileSync(join(dir, `${f}.${ext}`), readFileSync(join(dir, `${f}.${ext}`), "utf8").split("\n").filter((l) => ext === "json" || !l.includes(ANA)).join("\n").replaceAll(ANA, "nadienadiena"));
    writeFileSync(join(dir, "roles.json.tmp"), "{\"a medias");
    const log: string[] = [], srv = await arrancar(dir, log);
    try {
      await hasta(() => log.some((l) => l.includes("[personas] borrado terminado")), "finished by itself");
      assert.deepEqual(nombran(dir, ANA), []);
      const r = guardadoDe(dir, "roles");
      assert.deepEqual(r.get(`veto:${marcaDe(ANA)}`), { nombre: marcaDe(ANA).slice(0, 9), motivo: "veto anterior / earlier ban", por: "", cuando: AYER });
      assert.equal(r.get("silencios")[0].id, marcaDe(ANA));
    } finally { await srv.close(); }
    // she comes back with the same identity: still banned
    const otra = await arrancar(dir);
    try {
      const ana = await entra(otra, ANA);
      await hasta(() => ana.avisos().some((x) => /Estás vetado/.test(x)), "banned");
      await hasta(() => dentro(otra, ANA).length === 0, "and out");
      const jefa = await entra(otra, JEFA);
      await jefa.orden(`/dueño ${ADMIN}`, /Ya eres dueño/);
      await jefa.orden(`/perdonar ${marcaDe(ANA).slice(0, 9)}`, /puede volver a entrar/);
      const vuelve = await entra(otra, ANA);
      await vuelve.orden("/roles", /./);
      assert.equal(dentro(otra, ANA).length, 1);
    } finally { await otra.close(); }
  }
});
