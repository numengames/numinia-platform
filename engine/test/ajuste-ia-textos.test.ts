// The owner's setting about AIs says exactly what it covers, and cable refusals follow the world's language.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { Msg, ServerPart } from "../packages/feature/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { signer } from "../packages/server/src/secret.ts";
import { escribirMundo, leerMundo } from "../packages/server/src/mundo.ts";
import { idiomaDelMundo } from "../packages/server/src/idiomas.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import chat from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import funciones from "../features/servidor.ts";
import { conMundo } from "../features/mundo.ts";
import { trasContestar } from "./util/confirma.ts";

const ADMIN = "codigo-de-administracion-largo";
const sign = signer("una-clave-de-prueba-larga");

function mundo(idioma: string, cables?: ServerPart) {
  const ahora = () => Date.parse("2026-12-27T00:00:00Z");
  const roles = crearRoles({ construir: true, admin: ADMIN, firmar: sign, ahora, idioma, log: () => {} });
  const inst = new Instance({ seed: 3, capacity: 16, k: 8, snapshotEvery: 2, identitySign: sign, now: ahora, agentes: { sign, nombre: (id) => id }, puede: roles.puede, log: () => {}, features: [chat, crearObjetos(), ...(cables ? [cables] : []), roles.part] });
  const paginas: (() => void)[] = [];
  const pump = () => { for (let i = 0; i < TICK_HZ + 2; i++) { for (const p of paginas) p(); inst.tick(); for (const p of paginas) p(); } };
  const conectar = (t: ReturnType<Instance["join"]>, s: ClientSession, paso: () => void) => {
    const rechazos: string[] = [], avisos: string[] = [];
    s.features.tap((f, e, m) => { if (e === "rechazado") rechazos.push(String(m.motivo)); if (f === "chat" && e === "aviso") avisos.push(String(m.texto)); });
    paginas.push(paso);
    const hacer = (pieza: string, verbo: string, msg: Msg = {}) => { assert.ok(s.features.send(pieza, verbo, msg).ok, verbo); pump(); };
    return { hacer, rechazos, avisos, orden: (texto: string) => hacer("chat", "decir", { texto }) };
  };
  let hueco = 0;
  const persona = (opts: Partial<ConstructorParameters<typeof ClientSession>[1]> = {}) => {
    let token: string | null = null;
    const t = inst.join(hueco++), s = new ClientSession(t, { identity: { load: () => token, save: (x) => { token = x; } }, ...opts });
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
  const cablesPuestos = () => JSON.stringify([...inst.features.allState()].filter(([k]) => k.startsWith("disparadores:")));
  return { pump, persona, ia, cablesPuestos };
}

test("the setting on: the state and the confirmation say which part of the adventure it covers", () => {
  const textos = {
    es: ["Ahora las IA que construyen pueden cambiar lo ajeno: objetos, elementos, cables, el entorno (cielo y luz) y la aventura escrita por otras IA. Escribe /ia-ajeno sí o /ia-ajeno no.",
      "Desde ahora las IA que construyen pueden cambiar lo que no han puesto: objetos, elementos, cables, el entorno (cielo y luz) y la aventura escrita por otras IA."],
    en: ["Now AIs that build may change what is not theirs: objects, elements, wires, the environment (sky and light) and the adventure written by other AIs. Type /ia-ajeno sí or /ia-ajeno no.",
      "From now on AIs that build may change what they did not place: objects, elements, wires, the environment (sky and light) and the adventure written by other AIs."],
  };
  for (const [idioma, [estado, si]] of Object.entries(textos)) {
    const w = mundo(idioma), c = crearCliente(() => 0);
    const dueno = w.persona({ features: [c.part], view: { label() {}, bounce() {} } });
    const dice = (texto: string) => {
      const n = c.chat.lineas.filter((l) => l.tipo === "aviso").length;
      dueno.orden(texto);
      return c.chat.lineas.filter((l) => l.tipo === "aviso")[n]?.texto;
    };
    dice(`/dueño ${ADMIN}`);
    assert.equal(dice("/ia-ajeno sí"), si);
    assert.equal(dice("/ia-ajeno"), estado);
    for (const t of [estado!, si!]) assert.ok(Buffer.byteLength(t) <= 200, `${Buffer.byteLength(t)} bytes: ${t}`);
  }
});

test("a world whose folder says English: an AI's order on somebody else's cable is refused in English", () => {
  const raiz = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "cable-idioma-"));
  try {
    const entorno = join(raiz, "entorno"), aventura = join(raiz, "aventura");
    mkdirSync(entorno); mkdirSync(aventura);
    writeFileSync(join(aventura, "ficha.json"), JSON.stringify({ formato: "ficha@1", nombre: "Square", descripcion: "A place", idioma: "en" }));
    // as the server does at start: the parts from the world folder, the language from its card
    const partes = conMundo(funciones, leerMundo(entorno, () => {}), () => {}, escribirMundo(entorno, () => {}), { idioma: idiomaDelMundo(aventura) });
    const w = mundo(idiomaDelMundo(aventura), partes.find((p) => p.feature.id === "disparadores")!);
    const p = w.persona(), a = w.ia("alfa");
    p.hacer("disparadores", "crearDisparador", { disparador: "c1", nombre: "c1", tipo: "boton", x: 1, y: 0, z: 1, receptores: JSON.stringify([{ accion: "suena", sonido: "din" }]) });
    // D-186: a person is asked first; their yes is not the owner's /ia-ajeno
    const r = trasContestar(a, p, () => a.hacer("disparadores", "borrarDisparador", { disparador: "c1" }), w.cablesPuestos, { idioma: "en" });
    assert.match(w.cablesPuestos(), /disparadores:c1/);
    assert.deepEqual(r, ["An AI cannot change or delete a cable it did not place: the world's owner allows it with /ia-ajeno sí."]);
  } finally { rmSync(raiz, { recursive: true, force: true }); }
});
