// cerradura and lectura: who may do what, with and without an identity. Every combination of the two, pinned.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { fx } from "../packages/core/src/index.ts";
import { crearCerradura } from "../features/cerradura/server.ts";
import { crearCliente as clienteCerradura } from "../features/cerradura/client.ts";
import { crearLectura, leerLecturas } from "../features/lectura/server.ts";
import { crearCliente as clienteLectura } from "../features/lectura/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");

for (const identified of [true, false]) for (const role of [true, false]) {
  const who = `${identified ? "identified" : "without identity"}, ${role ? "with" : "without"} the role`;

  test(`cerradura permissions: ${who}`, () => {
    const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearCerradura()], identitySign: sign, puede: (_w, _a, e) => e === owner || role });
    let owner = -1;
    const page = (withId: boolean) => {
      const t = inst.join(0), cli = clienteCerradura();
      const s = new ClientSession(t, { ...(withId ? { identity: keeper() } : {}), features: [cli.part] });
      return { t, s, c: cli.cerradura };
    };
    const A = page(true), B = page(identified);
    const pump = () => { for (let i = 0; i < 3; i++) { A.t.flush(); B.t.flush(); inst.tick(); A.t.flush(); B.t.flush(); } };
    pump(); owner = A.s.entity;
    A.c.poner({ id: "code", metodo: "codigo", codigo: "1234", nombre: "a", x: 0, z: 0 });
    pump();
    A.c.poner({ id: "key", metodo: "llave", llave: "gold", nombre: "b", x: 0, z: 0 });
    pump();

    B.c.poner({ id: "mine", metodo: "llave", llave: "gold", nombre: "c", x: 0, z: 0 });
    pump();
    assert.equal(B.c.cerradura("mine") !== null, role, "poner");
    B.c.abrir("code", "0000");
    pump();
    assert.equal(B.c.cerradura("code")!.abierta, false, "a wrong code never opens");
    B.c.abrir("key");
    pump();
    assert.equal(B.c.cerradura("key")!.abierta, false, "no key, no opening");
    B.c.dar("gold");
    pump();
    assert.equal(B.c.estado.ultimaLlave, role ? "gold" : "", "dar");
    B.c.abrir("key");
    pump();
    assert.equal(B.c.cerradura("key")!.abierta, role, "the key opens for whoever was given it");
    B.c.abrir("code", "1234");
    pump();
    assert.equal(B.c.cerradura("code")!.abierta, true, "the right code opens for anybody");
    B.c.quitar("code");
    pump();
    assert.equal(B.c.cerradura("code") === null, role, "quitar");
  });

  test(`lectura permissions: ${who}`, () => {
    const book = { id: "book-1", x: 0, z: 0, radio: 2, titulo: "Book", paginas: [{ texto: "one" }, { texto: "two" }, { texto: "three" }] };
    const read = leerLecturas({ lecturas: [book] })!;
    const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearLectura(read.valor)], identitySign: sign, puede: (_w, a) => role && (a === "dirigir" || a === "mandar") });
    const t = inst.join(0), c = clienteLectura(), seen: string[] = [];
    const s = new ClientSession(t, { ...(identified ? { identity: keeper() } : {}), features: [c.part] });
    s.features.tap((f, e, m) => { if (f === "lectura" && (e === "pagina" || e === "rechazado" || e === "cerrado")) seen.push(e === "pagina" ? `pagina ${m.n}` : e); });
    const pump = () => { for (let i = 0; i < 3; i++) { t.flush(); inst.tick(); t.flush(); } };
    const place = (x: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(0); };
    const did = (verb: () => unknown) => { seen.length = 0; verb(); pump(); return seen.join(","); };
    pump(); place(0); pump();
    assert.equal(did(() => c.lectura.leer("book-1")), "pagina 1", "leer in reach");
    assert.equal(did(() => c.lectura.pagina(3)), "rechazado", "no skipping");
    assert.equal(did(() => c.lectura.pagina(2)), "pagina 2", "the next page");
    place(40); pump();
    assert.equal(did(() => c.lectura.leer("book-1")), "rechazado", "leer from far away");
    place(0); pump();
    seen.length = 0;
    s.features.send("lectura", "encender", { activa: false });
    pump();
    assert.equal(seen.includes("rechazado"), !role, "encender asks for the role");
  });
}
