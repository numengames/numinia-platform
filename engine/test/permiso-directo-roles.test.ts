// MIS-102: live sharing by session and screen with the REAL world roles (owner, Moderación, guests) and the default setting
// (moderators only). Synthetic headless instance: no sockets, no files of any world; the administration code is a test value.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { conFicha, defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { PANTALLA_MOTIVO, PANTALLA_VP8 } from "../packages/net/src/index.ts";
import { setBody } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { crearFichaViva } from "../packages/server/src/ficha-viva.ts";
import chat from "../features/chat/server.ts";
import { crearFichaMundo } from "../features/ficha-mundo/server.ts";
import { crearCliente } from "../features/ficha-mundo/client.ts";
import { carpeta } from "./util/tmp.ts";

const ADMIN = "codigo-de-prueba-sintetico";
const monitores = defineFeature({
  id: "objetos", version: 1, describe: "Monitores de prueba.",
  intents: { poner: { describe: "Pone los monitores.", spoken: "poner", fields: {} } },
  state: { describe: "Cosas.", fields: { tipo: { kind: "enum", values: ["video"], default: "video" }, x: { kind: "fixed", min: -100, max: 100, step: 0.1, default: 0 }, y: { kind: "fixed", min: -100, max: 100, step: 0.1, default: 0 }, z: { kind: "fixed", min: -100, max: 100, step: 0.1, default: 0 } } },
});

function mundo() {
  const sign = signer("una-clave-de-prueba-larga");
  const viva = crearFichaViva({ aventura: carpeta("permiso-directo-"), ficha: null, maxPlayers: 100, tieneImagen: () => true, dentro: () => 0, log: () => {} });
  const ficha = crearFichaMundo();
  assert.ok(conFicha(ficha));
  ficha.ficha.conectar({ ajustes: viva.ajustes, cambiar: viva.cambiar, compartir: viva.compartir });
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, log: () => {} });
  const objetos = serverPart(monitores, (api) => {
    api.on("poner", () => { for (const [k, x] of [["m1", 0], ["m2", 3]] as const) api.state.set(k, { tipo: "video", x, y: 1, z: -3 }); });
  });
  const inst = new Instance({ seed: 5, capacity: 8, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 }, identitySign: sign, puede: roles.puede, features: [chat, ficha, objetos, roles.part], log: () => {} });
  const dentro = new Set<ReturnType<typeof nueva>>();
  const pump = (n = 8) => { for (let i = 0; i < n; i++) { for (const p of dentro) p.t.flush(); inst.tick(); for (const p of dentro) p.t.flush(); } };
  let sitios = 0;
  /** A page. `llave` is what the browser keeps: handing it to another page is the same person in another session. */
  function nueva(llave: { token: string | null }) {
    const t = inst.join(sitios++), f = crearCliente();
    const s = new ClientSession(t, { features: [f.part], identity: { load: () => llave.token, save: (x) => { llave.token = x; } } });
    const fines: number[] = [];
    s.onPantallaEstado = (e) => { if (!e.vivo) fines.push(e.motivo); };
    return { t, s, llave, aj: f.ajustes, live: f.ajustes.live, fines };
  }
  const entra = (llave: { token: string | null } = { token: null }) => {
    const p = nueva(llave); dentro.add(p); pump();
    setBody(inst.sim, p.s.entity, { x: fx(0), y: 0, z: 0, vy: 0, air: 0, buf: 0 });
    return p;
  };
  type P = ReturnType<typeof entra>;
  const sale = (p: P) => { inst.disconnect(p.s.entity); dentro.delete(p); pump(); };
  const quien = (p: P) => inst.conns.find((c) => c.entity === p.s.entity)!.who!;
  const orden = (p: P, texto: string) => { assert.ok(p.s.features.send("chat", "decir", { texto }).ok); pump(); };
  const emite = (p: P, key: string) => { p.s.pantallaEmpezar(key, PANTALLA_VP8, 640, 360); pump(); return inst.pantallasVivas.deClave(key)?.emisor === p.s.entity; };
  const vivas = () => inst.pantallasVivas.vivas().length;
  // the cast: the owner sets the stage, then names one moderator
  const duena = entra();
  orden(duena, `/dueño ${ADMIN}`);
  assert.ok(duena.s.features.send("objetos", "poner", {}).ok); pump();
  const mod = entra(), invitada = entra();
  orden(duena, `/dar ${quien(mod).nombre} Moderación`);
  assert.equal(roles.puede(quien(mod), "dirigir"), true);
  assert.equal(roles.puede(quien(mod), "mandar"), false);
  assert.equal(viva.ajustes().compartir, "moderadores", "the default setting, nothing configured");
  /** `p` asks for `key` and `by` says yes. */
  const concede = (p: P, key: string, by: P = mod) => { p.live.request(key); pump(); assert.equal(p.live.mine?.outcome, "pending"); by.live.decide(p.live.mine!.ticket, "allow"); pump(); assert.equal(p.live.allowed(key), true); };
  return { inst, roles, pump, entra, sale, quien, orden, emite, vivas, concede, duena, mod, invitada };
}

test("moderators only: owner and moderator share directly; a guest needs a yes, for one screen; stopping keeps it, revoking ends it", () => {
  const W = mundo(), { duena, mod, invitada } = W;
  assert.equal(W.emite(invitada, "m1"), false);
  assert.equal(invitada.fines.at(-1), PANTALLA_MOTIVO.noPermitido);
  assert.equal(W.emite(duena, "m1"), true);
  assert.equal(W.emite(mod, "m2"), true);
  duena.s.pantallaParar(""); mod.s.pantallaParar(""); W.pump();
  W.concede(invitada, "m1");
  assert.equal(W.emite(invitada, "m2"), false, "another screen");
  invitada.live.request("m2"); W.pump();
  assert.equal(invitada.live.allowed("m2"), false);
  assert.equal(W.emite(invitada, "m1"), true);
  invitada.s.pantallaParar(""); W.pump();
  assert.equal(W.emite(invitada, "m1"), true, "the grant lasts the session, not one broadcast");
  mod.live.decide(invitada.live.mine!.ticket, "revoke"); W.pump();
  assert.equal(W.vivas(), 0);
  assert.equal(invitada.live.mine?.outcome, "revoked");
  assert.equal(W.emite(invitada, "m1"), false);
});

test("a grant belongs to one connection: not to a second tab, a reconnection or whoever gets the entity number next", () => {
  const W = mundo(), { mod, invitada } = W;
  W.concede(invitada, "m1");
  const pestana = W.entra({ ...invitada.llave });
  assert.equal(W.quien(pestana).id, W.quien(invitada).id, "same identity");
  assert.equal(W.emite(pestana, "m1"), false, "a second tab");
  assert.equal(W.emite(invitada, "m1"), true);
  const entidad = invitada.s.entity, ticket = invitada.live.mine!.ticket, id = W.quien(invitada).id;
  W.sale(invitada);
  assert.equal(W.vivas(), 0);
  assert.equal(mod.live.inbox.size, 0);
  assert.equal(W.inst.features.canShareLive(entidad, "m1"), false);
  const vuelve = W.entra(invitada.llave);
  assert.equal(W.quien(vuelve).id, id);
  assert.equal(vuelve.live.mine, null);
  assert.equal(W.emite(vuelve, "m1"), false);
  mod.live.decide(ticket, "allow"); W.pump();
  assert.equal(W.emite(vuelve, "m1"), false, "an old ticket does nothing");
  W.concede(vuelve, "m1");
  assert.notEqual(vuelve.live.mine!.ticket, ticket);
  const hueco = vuelve.s.entity;
  W.sale(vuelve);
  const otra = W.entra();
  if (otra.s.entity === hueco) assert.equal(W.emite(otra, "m1"), false);
  assert.equal(W.inst.features.canShareLive(otra.s.entity, "m1"), false);
});

test("without moderators: a pending request ends, a granted one stays; a returning moderator sees it and may revoke it", () => {
  const W = mundo(), { duena, mod, invitada } = W, otra = W.entra();
  W.concede(invitada, "m1");
  assert.equal(W.emite(invitada, "m1"), true);
  otra.live.request("m2"); W.pump();
  W.sale(mod); W.sale(duena); W.pump(24);
  assert.equal(otra.live.mine?.outcome, "absent");
  assert.equal(invitada.live.allowed("m1"), true);
  assert.equal(W.vivas(), 1, "the broadcast goes on with nobody moderating");
  const vuelve = W.entra(mod.llave);
  assert.equal(W.roles.puede(W.quien(vuelve), "dirigir"), true, "the role is the identity's");
  assert.equal(vuelve.live.inbox.get(invitada.live.mine!.ticket)?.outcome, "allowed");
  vuelve.live.decide(invitada.live.mine!.ticket, "revoke"); W.pump();
  assert.equal(W.vivas(), 0);
});

test("role changes apply at once: a removed moderator decides nothing; a promoted applicant no longer needs the request", () => {
  const W = mundo(), { duena, mod, invitada } = W;
  invitada.live.request("m1"); W.pump();
  const ticket = invitada.live.mine!.ticket;
  assert.equal(mod.live.inbox.size, 1);
  W.orden(duena, `/quitar ${W.quien(mod).nombre} Moderación`);
  assert.equal(mod.live.inbox.size, 0);
  mod.live.decide(ticket, "allow"); W.pump();
  assert.equal(invitada.live.mine?.outcome, "pending");
  assert.equal(W.emite(invitada, "m1"), false);
  assert.equal(W.emite(mod, "m2"), false);
  W.orden(duena, `/dar ${W.quien(invitada).nombre} Moderación`);
  assert.equal(invitada.live.mine?.outcome, "cancelled");
  assert.equal(W.emite(invitada, "m1"), true, "now by role");
  W.orden(duena, `/quitar ${W.quien(invitada).nombre} Moderación`); W.pump(24);
  assert.equal(W.vivas(), 0, "losing the role ends the broadcast");
});
