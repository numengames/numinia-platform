// What a world's roles allow and refuse around passes and a person's data: every actor × order × target, pinned. Drives
// crearRoles with a hand-made ServerApi, so it is synchronous and every effect (notices, store writes) can be read.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import type { Msg, ServerApi } from "../packages/feature/src/index.ts";
import type { Who } from "../packages/instance/src/index.ts";
import { crearRoles, marcaDe, RENOVAR_MIN_MS } from "../packages/server/src/roles-mundo.ts";
import { leerClave } from "../packages/server/src/pase.ts";
import { PASE_HOY } from "./pase-hoy.ts";
import { b64 } from "./util/base.ts";

const par = generateKeyPairSync("ed25519");
const RAW = par.publicKey.export({ format: "jwk" }).x as string;
const KID = createHash("sha256").update(Buffer.from(RAW, "base64url")).digest("hex").slice(0, 8);
const CLAVE = (() => { const r = leerClave(RAW); assert.ok(r.ok); return r.value; })();
const MUNDO = "agora-plaza", ADMIN = "codigo-de-administracion-largo";
const T0 = Date.parse("2026-10-16T10:00:00Z");
const PIA = `p_${"a".repeat(32)}`, PEP = `p_${"b".repeat(32)}`, ORG_IA = `a_${"ab".repeat(16)}`;

function pase(t: number, o: Record<string, unknown> = {}): string {
  const s = Math.floor(t / 1000);
  const carga = { v: 1, iss: "numinia.com", aud: MUNDO, sub: PIA, org: "org-1", perm: ["enter-worlds"], height: 0, roles: [], iat: s, exp: s + 600, ...o };
  const firmado = `${b64(JSON.stringify({ alg: "EdDSA", typ: "numinia-world-pass", kid: KID }))}.${b64(JSON.stringify(carga))}`;
  return `${firmado}.${b64(sign(null, Buffer.from(firmado), par.privateKey))}`;
}
const paseIA = (t: number, o: Record<string, unknown> = {}) => pase(t, { sub: ORG_IA, kind: "agent", state: "activa", name: "Ada", perm: ["enter-worlds", "build-in-worlds", "manage-organization", "administrator"], height: Number.MAX_VALUE, ...o });

const ID = { vera: "veraveravera", mora: "moramoramora", adela: "adelaadelaad", olga: "olgaolgaolga", omar: "omaromaromar", fuera: "nnnnnnnnnnnn" } as const;

/** One world: people already connected, the roles they hold, and every effect written down. */
function mundo(sinDatos = false) {
  let ahora = T0;
  const guardado = new Map<string, unknown>([[`m:${ID.mora}`, ["moderacion"]], [`m:${ID.adela}`, ["administracion"]]]);
  const gente = new Map<number, Who>(), efectos: string[] = [], avisos = new Map<number, string[]>(), cerradas: number[] = [], montado: string[] = [];
  const ticks: (() => void)[] = [], oyen = new Map<string, (m: Msg) => unknown>(), identificar: ((e: number, w: Who) => void)[] = [], irse: ((e: number) => void)[] = [];
  const rutas = new Map<string, (req: { params: Record<string, string> }) => { status?: number; body: unknown }>();
  let persona: { reunir: (id: string) => unknown; olvidar: (id: string) => void } | undefined;
  const api = {
    id: "roles",
    store: { get: (k: string) => guardado.get(k), set: (k: string, v: unknown) => { guardado.set(k, structuredClone(v)); efectos.push(`set ${k}`); return true; }, delete: (k: string) => { guardado.delete(k); efectos.push(`delete ${k}`); }, keys: () => [...guardado.keys()], purge: () => { efectos.push("purge"); } },
    emit: (ev: string, m: Msg) => { efectos.push(`emit ${ev}`); if (ev === "aviso") (avisos.get(Number(m.quien)) ?? avisos.set(Number(m.quien), []).get(Number(m.quien))!).push(String(m.texto)); return 1; },
    players: () => [...gente.keys()], who: (e: number) => gente.get(e) ?? null, position: () => null, teletransportar: () => {},
    route: (metodo: string, ruta: string, fn: never) => { montado.push(`route ${metodo} ${ruta}`); rutas.set(ruta, fn); },
    onTick: (fn: () => void) => { montado.push("onTick"); ticks.push(fn); },
    retener: () => { montado.push("retener"); }, // D-186: roles holds what an AI asks and cannot be undone
    onPersona: (p: never) => { montado.push("onPersona"); persona = p; },
    onIdentify: (fn: (e: number, w: Who) => void) => { montado.push("onIdentify"); identificar.push(fn); },
    onLeave: (fn: (e: number) => void) => { montado.push("onLeave"); irse.push(fn); },
    listen: (f: string, ev: string, fn: (m: Msg) => unknown) => { montado.push(`listen ${f}.${ev}`); oyen.set(`${f}.${ev}`, fn); },
  } as unknown as ServerApi;
  const datos = { reunir: async (id: string) => ({ persona: id }), guardar: async () => { efectos.push("disco"); }, olvidar: async (id: string) => { efectos.push(`olvidar ${id}`); persona!.olvidar(id); }, quedan: async () => [] as string[] };
  const roles = crearRoles({
    construir: false, admin: ADMIN, ahora: () => ahora, cerrar: (e) => { cerradas.push(e); },
    pase: { ...PASE_HOY, clave: CLAVE, mundo: MUNDO, org: "org-1" },
    ...(sinDatos ? {} : { personas: () => datos as never }),
  });
  roles.part.setup(api);
  let n = 0;
  const entra = (w: Who | null): number => { const e = ++n; gente.set(e, w ?? (undefined as never)); if (w) for (const f of identificar) f(e, w); return e; };
  const conPase = (token: string): { e: number; who: Who | null } => { const e = ++n; const who = roles.credencial(e, token, { id: "guestguestgu", nombre: "Invitado" }); gente.set(e, who ?? { id: "guestguestgu", nombre: "Invitado" }); for (const f of identificar) f(e, gente.get(e)!); return { e, who }; };
  const orden = async (e: number, texto: string): Promise<void> => { oyen.get("chat.orden")!({ quien: e, texto: texto.replace(/^\//, "") } as never); await new Promise((r) => setImmediate(r)); };
  const tick = async (): Promise<void> => { for (const f of ticks) f(); await new Promise((r) => setImmediate(r)); };
  const sale = (e: number) => { for (const f of irse) f(e); gente.delete(e); };
  return { roles, entra, conPase, orden, tick, sale, gente, guardado, efectos, avisos, cerradas, montado, rutas, persona: () => persona!, reloj: (ms: number) => { ahora = ms; } };
}
type Mundo = ReturnType<typeof mundo>;

const ACTORES = ["vera", "mora", "adela", "olga", "pia-manda", "pep", "bot", "ia-org", "nadie"] as const;
const DIANAS = ["", "Vera", "Mora", "Adela", "Olga", "Omar", "Bot · IA", "Nadie", ID.vera, ID.olga, ID.fuera, "ia-bot"] as const;

/** A full room, and the entity of the actor. */
async function sala(actor: (typeof ACTORES)[number], sinDatos = false): Promise<{ W: Mundo; yo: number }> {
  const W = mundo(sinDatos), de: Record<string, number> = {};
  de.vera = W.entra({ id: ID.vera, nombre: "Vera" });
  de.mora = W.entra({ id: ID.mora, nombre: "Mora" });
  de.adela = W.entra({ id: ID.adela, nombre: "Adela" });
  de.olga = W.entra({ id: ID.olga, nombre: "Olga" });
  de.omar = W.entra({ id: ID.omar, nombre: "Omar" });
  de.bot = W.entra({ id: "ia-bot", nombre: "Bot · IA" });
  await W.orden(de.olga, `/dueño ${ADMIN}`); await W.orden(de.omar, `/dueño ${ADMIN}`);
  de["pia-manda"] = W.conPase(pase(T0, { perm: ["enter-worlds", "administrator"], height: 2, name: "Pía" })).e;
  de.pep = W.conPase(pase(T0, { sub: PEP, name: "Pep" })).e;
  de["ia-org"] = W.conPase(paseIA(T0)).e;
  de.nadie = W.entra(null);
  W.avisos.clear(); W.efectos.length = 0;
  return { W, yo: de[actor] };
}

const CODIGOS: [RegExp, string][] = [
  [/^Una IA no pide/, "ia"], [/^Primero hace falta/, "quien-eres"], [/^Este servidor no puede/, "sin-datos"], [/^No tienes permiso/, "sin-permiso"],
  [/^Una IA no es una persona/, "es-ia"], [/^Esa persona está a tu altura/, "altura"], [/^No veo a nadie/, "no-veo"], [/^¿A quién\?/, "a-quien"],
  [/^Eso no te lo puedes/, "a-ti"], [/^Se borra para siempre lo tuyo/, "confirma-tuyo"], [/^Se borra para siempre lo suyo/, "confirma-suyo"],
  [/^Los datos están listos/, "listos"], [/^Borrando…/, "borrando"], [/^Tus datos de este mundo se están borrando/, "me-sacan"],
];
/** What the actor heard, plus whose erasure was started. */
function resultado(W: Mundo, yo: number): string {
  const oido = (W.avisos.get(yo) ?? []).map((t) => CODIGOS.find(([r]) => r.test(t))?.[1] ?? `?${t}`);
  const borra = W.efectos.filter((x) => x.startsWith("set borrar:")).map((x) => `borra:${x.slice(11)}`);
  return [...oido, ...borra].join("+") || "-";
}

async function tabla(): Promise<Record<string, string>> {
  const t: Record<string, string> = {};
  for (const actor of ACTORES) {
    for (const sinDatos of [false, true]) {
      const propias: string[] = [];
      for (const textos of [["/mis-datos"], ["/borrar-mis-datos"], ["/borrar-mis-datos sí"], ["/borrar-mis-datos", "/borrar-mis-datos sí"]]) {
        const { W, yo } = await sala(actor, sinDatos);
        for (const x of textos) await W.orden(yo, x);
        propias.push(resultado(W, yo));
      }
      t[`${actor}${sinDatos ? " sin datos" : ""} propios`] = propias.join(" | ");
    }
    for (const orden of ["/datos-de", "/borrar-datos-de"]) {
      const fila: string[] = [];
      for (const diana of DIANAS) {
        const { W, yo } = await sala(actor);
        await W.orden(yo, `${orden} ${diana}`.trim());
        if (orden === "/borrar-datos-de") await W.orden(yo, `${orden} ${diana} sí`);
        fila.push(resultado(W, yo));
      }
      t[`${actor} ${orden}`] = fila.join(" | ");
    }
  }
  return t;
}

const ESPERADO: Record<string, string> = {
  "vera propios": "listos | confirma-tuyo | confirma-tuyo | confirma-tuyo+me-sacan+borra:veraveravera",
  "vera sin datos propios": "sin-datos | sin-datos | sin-datos | sin-datos+sin-datos",
  "vera /datos-de": "sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "vera /borrar-datos-de": "sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso",
  "mora propios": "listos | confirma-tuyo | confirma-tuyo | confirma-tuyo+me-sacan+borra:moramoramora",
  "mora sin datos propios": "sin-datos | sin-datos | sin-datos | sin-datos+sin-datos",
  "mora /datos-de": "sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "mora /borrar-datos-de": "sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso",
  "adela propios": "listos | confirma-tuyo | confirma-tuyo | confirma-tuyo+me-sacan+borra:adelaadelaad",
  "adela sin datos propios": "sin-datos | sin-datos | sin-datos | sin-datos+sin-datos",
  "adela /datos-de": "a-quien | listos | listos | a-ti | altura | altura | es-ia | no-veo | listos | altura | listos | no-veo",
  "adela /borrar-datos-de": "a-quien+a-quien | confirma-suyo+borrando+borra:veraveravera | confirma-suyo+borrando+borra:moramoramora | a-ti+a-ti | altura+altura | altura+altura | es-ia+es-ia | no-veo+no-veo | confirma-suyo+borrando+borra:veraveravera | altura+altura | confirma-suyo+borrando+borra:nnnnnnnnnnnn | no-veo+no-veo",
  "olga propios": "listos | confirma-tuyo | confirma-tuyo | confirma-tuyo+me-sacan+borra:olgaolgaolga",
  "olga sin datos propios": "sin-datos | sin-datos | sin-datos | sin-datos+sin-datos",
  "olga /datos-de": "a-quien | listos | listos | listos | a-ti | altura | es-ia | no-veo | listos | altura | listos | no-veo",
  "olga /borrar-datos-de": "a-quien+a-quien | confirma-suyo+borrando+borra:veraveravera | confirma-suyo+borrando+borra:moramoramora | confirma-suyo+borrando+borra:adelaadelaad | a-ti+a-ti | altura+altura | es-ia+es-ia | no-veo+no-veo | confirma-suyo+borrando+borra:veraveravera | altura+altura | confirma-suyo+borrando+borra:nnnnnnnnnnnn | no-veo+no-veo",
  "pia-manda propios": "listos | confirma-tuyo | confirma-tuyo | confirma-tuyo+me-sacan+borra:p_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "pia-manda sin datos propios": "sin-datos | sin-datos | sin-datos | sin-datos+sin-datos",
  "pia-manda /datos-de": "a-quien | listos | listos | altura | altura | altura | es-ia | no-veo | listos | altura | listos | no-veo",
  "pia-manda /borrar-datos-de": "a-quien+a-quien | confirma-suyo+borrando+borra:veraveravera | confirma-suyo+borrando+borra:moramoramora | altura+altura | altura+altura | altura+altura | es-ia+es-ia | no-veo+no-veo | confirma-suyo+borrando+borra:veraveravera | altura+altura | confirma-suyo+borrando+borra:nnnnnnnnnnnn | no-veo+no-veo",
  "pep propios": "listos | confirma-tuyo | confirma-tuyo | confirma-tuyo+me-sacan+borra:p_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "pep sin datos propios": "sin-datos | sin-datos | sin-datos | sin-datos+sin-datos",
  "pep /datos-de": "sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "pep /borrar-datos-de": "sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso | sin-permiso+sin-permiso",
  "bot propios": "ia | ia | ia | ia+ia",
  "bot sin datos propios": "ia | ia | ia | ia+ia",
  "bot /datos-de": "ia | ia | ia | ia | ia | ia | ia | ia | ia | ia | ia | ia",
  "bot /borrar-datos-de": "ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia",
  "ia-org propios": "ia | ia | ia | ia+ia",
  "ia-org sin datos propios": "ia | ia | ia | ia+ia",
  "ia-org /datos-de": "ia | ia | ia | ia | ia | ia | ia | ia | ia | ia | ia | ia",
  "ia-org /borrar-datos-de": "ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia | ia+ia",
  "nadie propios": "quien-eres | quien-eres | quien-eres | quien-eres+quien-eres",
  "nadie sin datos propios": "quien-eres | quien-eres | quien-eres | quien-eres+quien-eres",
  "nadie /datos-de": "quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres",
  "nadie /borrar-datos-de": "quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres | quien-eres+quien-eres",
};

test("a person's data: every actor, order and target is allowed or refused as pinned", async () => {
  const t = await tabla();
  assert.deepEqual(t, ESPERADO);
});

test("the pieces register with the server in the same order", () => {
  assert.deepEqual(mundo().montado, ["onPersona", "route GET /mis-datos/:token", "onTick", "retener", "listen baculo.concesion", "listen chat.orden", "onIdentify", "onLeave", "onTick"]);
});

test("passes: who gets in, with what, and until when", async () => {
  const W = mundo(), ver = (id: string) => { const a = W.roles.acceso(id); return `${a.dueno ? "dueño " : ""}${a.altura} ${[...a.permisos].sort().join(",")}`; };
  assert.equal(W.conPase("no-es-un-pase").who, null);
  assert.equal(W.avisos.size, 1, "the refusal is told once, at identify");
  assert.equal(W.conPase(pase(T0, { aud: "otro-mundo" })).who, null);
  const pia = W.conPase(pase(T0, { perm: ["enter-worlds", "ban-members"], height: 3, name: "Pía" }));
  assert.deepEqual(pia.who, { id: PIA, nombre: "Pía" });
  assert.equal(ver(PIA), "3 ban-members,enter-worlds");
  assert.equal(W.roles.avalada(PIA), true);
  W.conPase(pase(T0, { sub: PEP, height: Number.MAX_VALUE }));
  assert.equal(W.roles.acceso(PEP).dueno, true);
  const ia = W.conPase(paseIA(T0, { state: "dormida" }));
  assert.equal(ia.who!.id, `ia-${ORG_IA}`);
  assert.equal(ver(`ia-${ORG_IA}`), "0 enter-worlds");
  assert.equal(W.roles.organizacionDeAgente(`ia-${ORG_IA}`), "org-1");
  assert.deepEqual(W.roles.pases(), { recibidos: 5, aceptados: 3, rechazados: 2, ultimoMotivo: "mundo" });
  // renew
  assert.equal(W.roles.renovar(pia.e, pase(T0)), "esta conexión no entró con un pase de IA de organización");
  assert.equal(W.roles.renovar(ia.e, paseIA(T0)), "renovaciones demasiado seguidas");
  W.reloj(T0 + RENOVAR_MIN_MS);
  assert.equal(W.roles.renovar(ia.e, "x"), "pase rechazado (forma)");
  for (const o of [{ sub: `a_${"cd".repeat(16)}` }, { aud: "otro-mundo" }, { org: "org-2" }, { kind: undefined, sub: PIA }]) assert.match(W.roles.renovar(ia.e, paseIA(T0, o))!, /otro agente, mundo u organización|pase rechazado/);
  assert.equal(W.roles.renovar(ia.e, paseIA(T0 - 30_000)), "el pase nuevo es más viejo que el que ya tiene");
  assert.equal(ver(`ia-${ORG_IA}`), "0 enter-worlds");
  W.efectos.length = 0;
  assert.equal(W.roles.renovar(ia.e, paseIA(T0 + RENOVAR_MIN_MS)), null);
  assert.equal(ver(`ia-${ORG_IA}`), "0 build-in-worlds,enter-worlds");
  assert.deepEqual(W.efectos, ["emit cambio", "emit ia", "emit iaBurbuja", "emit iaLlamada"]);
  // a second connection of the same agent closes the first
  const otra = W.conPase(paseIA(T0 + RENOVAR_MIN_MS));
  await W.tick();
  assert.deepEqual(W.cerradas, [ia.e]);
  W.sale(ia.e);
  assert.equal(ver(`ia-${ORG_IA}`), "0 build-in-worlds,enter-worlds", "the newer connection keeps the pass");
  // expiry, then leaving forgets every pass
  W.reloj(T0 + 602_000); await W.tick();
  assert.deepEqual(W.cerradas, [ia.e, otra.e]);
  W.sale(otra.e); W.sale(pia.e);
  assert.equal(ver(`ia-${ORG_IA}`), "0 enter-worlds", "no pass, no role: nothing but what @todos gives an AI");
  assert.equal(W.roles.avalada(PIA), false);
  assert.equal(W.roles.organizacionDeAgente(`ia-${ORG_IA}`), null);
});

test("an erase: the effects go in this order, and only what was theirs goes", async () => {
  const W = mundo(), mora = W.entra({ id: ID.mora, nombre: "Mora" }), vera = W.entra({ id: ID.vera, nombre: "Vera" });
  await W.orden(mora, "/silenciar Vera 5");
  await W.orden(vera, "/bloquear Mora");
  await W.orden(vera, "/denunciar Mora ruido");
  await W.orden(vera, "/nombre Vero");
  const tiene = W.persona().reunir(ID.vera) as Record<string, unknown>;
  assert.deepEqual(Object.keys(tiene), ["nombre", "bloqueados", "silenciadoHasta", "denunciasHechas"]);
  await W.orden(vera, "/mis-datos");
  const token = /\/mis-datos\/([\w-]+)/.exec(W.avisos.get(vera)!.at(-1)!)![1];
  assert.deepEqual(W.rutas.get("/mis-datos/:token")!({ params: { token } }).body, { persona: ID.vera });
  await W.orden(vera, "/borrar-mis-datos");
  W.efectos.length = 0;
  await W.orden(vera, "/borrar-mis-datos sí");
  assert.deepEqual(W.efectos, [`set borrar:${ID.vera}`, "emit aviso"]);
  assert.match(W.roles.motivoFuera(ID.vera)!, /^Se están borrando/);
  await W.tick();
  assert.deepEqual(W.cerradas, [vera], "they leave first");
  W.sale(vera); W.efectos.length = 0;
  await W.tick();
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
  const marca = marcaDe(ID.vera);
  assert.deepEqual(W.efectos, ["disco", `olvidar ${ID.vera}`, "set silencios", "set denuncias", `olvidar ${ID.vera}`, `delete borrar:${ID.vera}`, "purge", "disco"]);
  assert.equal((W.guardado.get("silencios") as { id: string }[])[0].id, marca);
  assert.equal((W.guardado.get("denuncias") as { de: string }[])[0].de, "");
  assert.equal(W.roles.motivoFuera(ID.vera), null);
  assert.equal(W.rutas.get("/mis-datos/:token")!({ params: { token } }).status, 404, "their download address goes too");
});
