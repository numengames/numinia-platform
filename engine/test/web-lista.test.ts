// web allow-list (AC3-M2): a borrowed staff puts screens of listed sites but never widens the list, and an entry
// without a port covers https on its normal port only; screens saved before that are kept, with a line in the log.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { crearBaculo } from "../features/baculo/server.ts";
import { crearCliente as crearClienteBaculo } from "../features/baculo/client.ts";
import { crearWeb } from "../features/web/server.ts";
import { arranque } from "../packages/feature/src/arranque.ts";
import { crearCliente as crearWebCliente } from "../features/web/client.ts";
import { motivoUrl, leerWebMundo } from "../features/web/feature.ts";

const sign = signer("una-clave-de-prueba-larga"), ADMIN = "codigo-de-administracion-largo";
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };

function mundo(idioma: string) {
  const pedidas: string[] = [];
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, cerrar: (e) => inst.disconnect(e), log: () => {} });
  const web = crearWeb({ dominios: ["numinia.org"], pantallas: [], idioma, probar: async (u) => { pedidas.push(u); return null; } });
  const inst: Instance = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [chatServer, crearBaculo({ sitios: [{ x: 10, z: 0 }] }), web, roles.part], log: () => {}, identitySign: sign, puede: (who, accion) => roles.puede(who, accion) });
  const gente = Array.from({ length: 2 }, (_, i) => {
    const t = inst.join(i), c = crearChat(), b = crearClienteBaculo(), w = crearWebCliente();
    const s = new ClientSession(t, { features: [c.part, b.parts[0], w.part], identity: keeper(), view: { label() {}, bounce() {} } });
    return { t, s, chat: c.chat, baculo: b.baculo, web: w.web };
  });
  const pump = (n = TICK_HZ + 2) => { for (let k = 0; k < n; k++) { for (const p of gente) p.t.flush(); inst.tick(); for (const p of gente) p.t.flush(); } };
  pump();
  const [dueno, invitado] = gente;
  assert.deepEqual(dueno.chat.decir(`/dueño ${ADMIN}`), { ok: true }); pump();
  inst.sim.tf.cols.x[invitado.s.entity] = fx(10); inst.sim.tf.cols.z[invitado.s.entity] = fx(0); pump();
  invitado.baculo.coger("b1"); pump();
  assert.equal(invitado.web.estado.puede, true, "the staff lends directing");
  return { dueno, invitado, pump, pedidas };
}

test("AC3-M2 1: whoever only holds the staff puts screens of listed sites and is told why a new one is refused (es and en)", () => {
  for (const [idioma, frase] of [["es", /Solo quien manda en este mundo/], ["en", /Only whoever rules this world/]] as const) {
    const W = mundo(idioma);
    W.invitado.web.poner({ url: "https://numinia.org/", x: 0, z: 0 }); W.pump();
    assert.equal(W.invitado.web.pantallas().length, 1);
    W.invitado.web.dominioPoner("127.0.0.1"); W.pump();
    assert.match(W.invitado.web.estado.ultimoRechazo, frase);
    W.invitado.chat.decir("/web dominio 127.0.0.1:9001"); W.pump();
    assert.match(W.invitado.chat.lineas.filter((l) => l.tipo === "aviso").at(-1)!.texto, frase);
    W.invitado.web.poner({ url: "http://127.0.0.1:9001/", x: 0, z: 0 }); W.pump();
    assert.equal(W.invitado.web.pantallas().length, 1);
    assert.deepEqual(W.pedidas, ["https://numinia.org/"], "nothing asked of the refused address");
  }
});

test("AC3-M2 2: who rules the world adds a site", () => {
  const W = mundo("es");
  W.dueno.web.dominioPoner("nuevo.example"); W.pump();
  assert.equal(W.dueno.web.estado.ultimoDominio, "poner nuevo.example");
  W.invitado.web.poner({ url: "https://nuevo.example/", x: 0, z: 0 }); W.pump();
  assert.equal(W.invitado.web.pantallas().length, 1);
});

test("AC3-M2 3: an entry without a port covers only the normal https port; a written port covers that one", () => {
  const sin = ["numinia.org", "127.0.0.1", "[::1]", "youtube.com"];
  for (const u of ["https://numinia.org/", "https://numinia.org:443/", "https://a.numinia.org/", "https://youtu.be/dQw4w9WgXcQ", "https://[::1]/"]) assert.equal(motivoUrl(u, sin), "", u);
  for (const u of ["https://numinia.org:8443/", "https://a.numinia.org:8443/", "http://127.0.0.1/", "http://127.0.0.1:9001/", "http://[::1]:9001/", "https://youtu.be:8443/x", "https://youtube.com:8443/"]) assert.notEqual(motivoUrl(u, sin), "", u);
  assert.equal(motivoUrl("https://numinia.org:8443/", ["numinia.org:8443"]), "");
  assert.equal(motivoUrl("https://numinia.org/", ["numinia.org:443"]), "");
  assert.equal(motivoUrl("http://127.0.0.1/", ["127.0.0.1:80"]), "");
  assert.notEqual(motivoUrl("https://numinia.org/", ["numinia.org:8443"]), "");
});

test("AC3-M2 4: saved lists and screens stay; one that leaned on another port is kept, logged and never asked for", () => {
  const log: string[] = [], pedidas: string[] = [];
  const estado = new Map<string, Record<string, unknown>>([["w1", { url: "https://guardado.example:8443/", titulo: "Vieja", fichero: false }]]);
  const api = {
    ...arranque,
    state: { get: (k: string) => estado.get(k), set: (k: string, v: Record<string, unknown>) => { estado.set(k, v); return true; }, delete: (k: string) => { estado.delete(k); }, keys: () => [...estado.keys()] },
    store: { get: () => "guardado.example", set: () => true, delete: () => {}, keys: () => ["d:firma"] },
    log: (l: string) => log.push(l), onJoin() {}, onIdentify() {}, onLeave() {}, onPersona() {}, estadoDe: () => new Map(), players: () => [], onTick() {}, listen() {}, on() {}, emit: () => 0, puede: () => false,
  };
  const { valor, problemas } = leerWebMundo({ dominios: ["numinia.org"], pantallas: [{ id: "f", url: "https://numinia.org:8443/", titulo: "Fichero", x: 0, z: 0 }] });
  assert.deepEqual(problemas, []);
  crearWeb({ ...valor, probar: async (u) => { pedidas.push(u); return null; } }).setup(api as never);
  assert.deepEqual([...estado.keys()].sort(), ["f", "w1"]);
  assert.deepEqual(pedidas, []);
  for (const id of ["w1", "f"]) assert.ok(log.some((l) => l.includes(`${id}:`) && l.includes("puerto")), id);
});
