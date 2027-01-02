// Cables record who placed them: an AI without the owner's setting (/ia-ajeno) only deletes or changes its own.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { Msg } from "../packages/feature/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { signer } from "../packages/server/src/secret.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { exportarMundo, importarMundo } from "../packages/server/src/mundo-zip.ts";
import type { Modo } from "../packages/server/src/mundo-zip.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { trasContestar } from "./util/confirma.ts";
import chat from "../features/chat/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearDisparadores, leerDisparadores, serializarDisparador } from "../features/disparadores/server.ts";
import type { OpcionesDecir } from "../features/disparadores/cable-decir.ts";

const ADMIN = "codigo-de-administracion-largo";
const sign = signer("una-clave-de-prueba-larga");
const SUENA = JSON.stringify([{ accion: "suena", sonido: "din" }]);
/** A cable that came with the world's file: nobody signed it. */
const DEL_MUNDO = { id: "mundo", nombre: "del mundo", tipo: "boton", x: 3, y: 0, z: 3, receptores: [{ accion: "suena", sonido: "din" }] };

type Opciones = { storage?: FileStorage; lista?: unknown[]; idioma?: string; decir?: OpcionesDecir };
function mundo(o: Opciones = {}) {
  const ahora = () => Date.parse("2026-12-23T00:00:00Z");
  const roles = crearRoles({ construir: true, admin: ADMIN, firmar: sign, ahora, idioma: o.idioma, log: () => {} });
  const leido = leerDisparadores({ disparadores: o.lista ?? [DEL_MUNDO] });
  assert.deepEqual(leido.problemas, []);
  let escrito: unknown[] = leido.disparadores;
  const cables = crearDisparadores({ disparadores: leido.disparadores, idioma: o.idioma, decir: o.decir, escribir: (ds) => { escrito = structuredClone(ds); } });
  const inst = new Instance({ seed: 3, capacity: 16, k: 8, snapshotEvery: 2, identitySign: sign, now: ahora, storage: o.storage, agentes: { sign, nombre: (id) => id }, puede: roles.puede, log: () => {}, features: [chat, crearObjetos(), cables, roles.part] });
  const paginas: (() => void)[] = [];
  const pump = () => { for (let i = 0; i < 22; i++) { for (const p of paginas) p(); inst.tick(); for (const p of paginas) p(); } }; // over a second: no rate limit
  const estado = () => new Map([...inst.features.allState()].filter(([k]) => k.startsWith("disparadores:")).map(([k, v]) => [k.slice("disparadores:".length), v as Msg]));
  let hueco = 0;
  const conectar = (t: ReturnType<Instance["join"]>, s: ClientSession, paso: () => void) => {
    const rechazos: string[] = [], informes: string[] = [], avisos: string[] = [];
    s.features.tap((f, e, m) => {
      if (f === "chat" && e === "aviso") avisos.push(String(m.texto));
      if (e === "rechazado" || e === "decirRechazado") rechazos.push(String(m.motivo));
      if (e === "probado") informes.push(String(m.informe));
    });
    paginas.push(paso);
    const hacer = (pieza: string, verbo: string, msg: Msg = {}) => { assert.ok(s.features.send(pieza, verbo, msg).ok, verbo); pump(); };
    const cable = (verbo: string, id: string, msg: Msg = {}) => hacer("disparadores", verbo, { disparador: id, ...msg });
    const crear = (id: string) => { cable("crearDisparador", id, { nombre: id, tipo: "boton", x: 1, y: 0, z: 1, receptores: SUENA }); assert.ok(estado().has(id), id); };
    return { hacer, cable, crear, borrar: (id: string) => cable("borrarDisparador", id), rechazos, informes, avisos, orden: (texto: string) => hacer("chat", "decir", { texto }), entity: () => s.entity };
  };
  const persona = () => {
    let token: string | null = null;
    const t = inst.join(hueco++), s = new ClientSession(t, { identity: { load: () => token, save: (x) => { token = x; } } });
    const p = conectar(t, s, () => { t.flush(); s.tick(0, 0); });
    pump();
    return p;
  };
  const ia = (id: string) => {
    const t = inst.join(hueco++), c = new Cuerpo(t, emitirAgente(sign, id, today(ahora())));
    const p = conectar(t, c.s, () => { t.flush(); c.paso(); });
    pump();
    return p;
  };
  const foto = () => JSON.stringify([...estado()]);
  return { inst, pump, estado, foto, persona, ia, escrito: () => escrito };
}
/** A person's cable, the world's own and one each from two AIs. */
function obra(o: Opciones = {}) {
  const w = mundo(o), p = w.persona(), a = w.ia("alfa"), b = w.ia("beta");
  p.crear("persona"); a.crear("alfa"); b.crear("beta");
  return { ...w, p, a, b };
}
const AJENOS = ["persona", "mundo", "beta"];
const PIDE = /una IA .*permiso del dueño del mundo \(\/ia-ajeno sí\)/;

test("an AI, the owner's setting off: it deletes its own cable and no other, and the refusal says how to ask", () => {
  const { a, b, p, estado, foto } = obra();
  for (const id of AJENOS) { // D-186: a person is asked first, and their yes is not the owner's setting
    const antes = foto(), r = trasContestar(a, p, () => a.borrar(id), foto);
    assert.equal(r.length, 1, id);
    assert.match(r[0]!, PIDE);
    assert.equal(foto(), antes, id);
  }
  assert.deepEqual([...estado().keys()].sort(), ["alfa", "beta", "mundo", "persona"]);
  assert.deepEqual(trasContestar(a, p, () => a.borrar("alfa"), foto), []);
  assert.ok(!estado().has("alfa"));
  // a person's no: the AI's own cable stays too
  assert.deepEqual(trasContestar(b, p, () => b.borrar("beta"), foto, { respuesta: "denegar" }), []);
  assert.ok(estado().has("beta"));
});

test("an AI, the owner's setting off: it does not edit, lock or switch off a cable it did not place; its own it does", () => {
  const { a, estado } = obra();
  const antes = JSON.stringify([...estado()]);
  const otro = JSON.stringify([{ accion: "suena", sonido: "exito" }]);
  const cambios: [string, Msg][] = [["editarReceptores", { receptores: otro }], ["editarDisparador", { nombre: "mio", tipo: "boton", receptores: otro }], ["activar", { si: false }], ["bloquear", { si: true }]];
  for (const id of AJENOS) for (const [verbo, msg] of cambios) a.cable(verbo, id, msg);
  assert.equal(JSON.stringify([...estado()]), antes);
  assert.equal(a.rechazos.length, AJENOS.length * cambios.length);
  for (const r of a.rechazos) assert.match(r, PIDE);
  for (const [verbo, msg] of cambios) a.cable(verbo, "alfa", msg);
  assert.equal(estado().get("alfa")!.nombre, "mio");
  assert.equal(estado().get("alfa")!.activa, false);
  assert.equal(a.rechazos.length, AJENOS.length * cambios.length);
  a.cable("probar", "persona");
  assert.match(a.informes.join("\n"), /NO puedes cambiar este cable: no lo pusiste tú/);
});

test("an AI, the owner's setting on: it deletes any cable without a lock", () => {
  const { a, p, estado, foto } = obra();
  p.orden(`/dueño ${ADMIN}`);
  p.orden("/ia-ajeno sí");
  p.cable("bloquear", "beta", { si: true });
  for (const id of AJENOS) { // D-186: each one waits for a person; the lock holds even after a yes
    const r = trasContestar(a, p, () => a.borrar(id), foto);
    if (id !== "beta") { assert.deepEqual(r, [], id); continue; }
    assert.equal(r.length, 1);
    assert.match(r[0]!, /candado/i);
  }
  assert.deepEqual([...estado().keys()].sort(), ["alfa", "beta"]);
});

test("a person who may build keeps deleting any cable", () => {
  const { p, estado } = obra();
  for (const id of ["persona", "mundo", "alfa", "beta"]) p.borrar(id);
  assert.equal(estado().size, 0);
  assert.deepEqual(p.rechazos, []);
});

test("undo gives a cable back to whoever had placed it, and does not let an AI change somebody else's", () => {
  const w = obra(), { a, p, estado, foto } = w;
  // a person deletes the AI's cable and undoes: it is the AI's again
  p.borrar("alfa");
  p.hacer("objetos", "deshacer");
  assert.ok(estado().has("alfa"));
  assert.deepEqual(trasContestar(a, p, () => a.borrar("alfa"), foto), []);
  assert.ok(!estado().has("alfa"), a.rechazos.join());
  // with the setting on the AI deletes and edits a person's; with it off again the deleted one comes back still the person's
  p.crear("otro");
  p.orden(`/dueño ${ADMIN}`);
  p.orden("/ia-ajeno sí");
  a.cable("editarReceptores", "persona", { receptores: JSON.stringify([{ accion: "suena", sonido: "exito" }]) });
  assert.deepEqual(trasContestar(a, p, () => a.borrar("otro"), foto), []);
  assert.ok(!estado().has("otro"));
  p.orden("/ia-ajeno no");
  a.hacer("objetos", "deshacer");
  assert.ok(estado().has("otro"), a.rechazos.join());
  assert.match(trasContestar(a, p, () => a.borrar("otro"), foto).join(), PIDE);
  assert.ok(estado().has("otro"));
  // and undoing its edit of a cable that is not its own is refused
  const antes = JSON.stringify(estado().get("persona"));
  a.rechazos.length = 0;
  a.hacer("objetos", "deshacer");
  assert.equal(JSON.stringify(estado().get("persona")), antes);
  assert.match(a.rechazos.join(), PIDE);
});

test("a cable said in words belongs to whoever confirmed it", async () => {
  const pensar = async () => ({ tipo: "boton", nombre: "dicho", receptores: [{ accion: "suena", sonido: "din" }], cooldown: 0 });
  const w = mundo({ decir: { pensar, sonidos: ["din"] } }), a = w.ia("alfa"), b = w.ia("beta");
  a.hacer("disparadores", "decirCable", { texto: "un botón que suene", idioma: "es" });
  await new Promise((r) => setImmediate(r));
  w.pump();
  a.hacer("disparadores", "confirmarCable", { propuesta: "p1" });
  assert.ok(w.estado().has("cable-1"), a.rechazos.join());
  b.borrar("cable-1"); // D-186: with no person connected there is nobody to say yes
  assert.match(b.rechazos.join(), /ahora no hay ninguna conectada/);
  assert.ok(w.estado().has("cable-1"));
  const p = w.persona();
  assert.match(trasContestar(b, p, () => b.borrar("cable-1"), w.foto).join(), PIDE);
  assert.ok(w.estado().has("cable-1"));
  assert.deepEqual(trasContestar(a, p, () => a.borrar("cable-1"), w.foto), []);
  assert.ok(!w.estado().has("cable-1"), a.rechazos.join());
});

test("the refusal in an English world", () => {
  const { a, p, estado, foto } = obra({ idioma: "en" });
  const r = trasContestar(a, p, () => a.borrar("persona"), foto, { idioma: "en" });
  assert.ok(estado().has("persona"));
  assert.match(r[0]!, /An AI cannot change or delete a cable it did not place: the world's owner allows it with \/ia-ajeno sí\./);
});

test("the note survives a restart and a full copy; lost (template, erased person) means somebody else's", async () => {
  const raiz = mkdtempSync(join(tmpdir(), "cables-de-quien-"));
  try {
    const datos = join(raiz, "datos"), aventura = join(raiz, "aventura");
    mkdirSync(aventura, { recursive: true });
    const storage = new FileStorage(datos);
    const w = obra({ storage });
    w.a.crear("fuera");
    await storage.flush();
    const guardados = (w.escrito() as Parameters<typeof serializarDisparador>[0][]).map(serializarDisparador);

    /** Boot on `dir` with those cables and let «alfa» try to delete `id`. */
    const intenta = (dir: string, cables: unknown[], id: string) => {
      const otro = mundo({ storage: new FileStorage(dir), lista: cables }), p = otro.persona(), a = otro.ia("alfa");
      const r = trasContestar(a, p, () => a.borrar(id), otro.foto), borrado = !otro.estado().has(id);
      if (borrado) assert.deepEqual(r, []); else assert.match(r.join(), PIDE);
      return borrado;
    };
    const copiar = async (modo: Modo, a: string) => {
      const zip = join(raiz, `${modo}.zip`), salida = createWriteStream(zip);
      await exportarMundo(salida, { datos, subidas: null, aventura, entorno: null }, { build: "x", commit: "0".repeat(40), imagen: "x" }, new Date(), modo);
      await new Promise<void>((ok) => salida.end(ok));
      await importarMundo(zip, join(raiz, a));
      return join(raiz, a, "datos");
    };
    assert.equal(intenta(await copiar("copia", "copia"), guardados, "alfa"), true, "a full copy keeps the author");
    assert.equal(intenta(await copiar("plantilla", "plantilla"), guardados, "alfa"), false, "a template drops it: nobody's");

    // a start where the cable is missing from the file (a broken line) does not lose who placed it
    const otroArranque = new FileStorage(datos);
    mundo({ storage: otroArranque, lista: guardados.filter((d) => d.id !== "fuera") });
    await otroArranque.flush();
    assert.equal(intenta(datos, guardados, "fuera"), true);

    // erasing the AI takes its name off the note; the cable stays
    const tercero = new FileStorage(datos);
    const m = mundo({ storage: tercero, lista: guardados });
    assert.ok(JSON.stringify(m.inst.features.reunirPersona("ia-alfa")).includes("a:alfa"));
    m.inst.features.olvidarPersona("ia-alfa");
    await tercero.flush();
    assert.ok(!JSON.stringify(m.inst.features.reunirPersona("ia-alfa")).includes("ia-alfa"));
    assert.equal(intenta(datos, guardados, "alfa"), false);
  } finally { rmSync(raiz, { recursive: true, force: true }); }
});
