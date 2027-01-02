// What a world's chat orders about roles allow and refuse: every actor × order × target, pinned, plus one digest of every
// word said and every effect, in order. Drives crearRoles with a hand-made ServerApi (synchronous, all effects readable).
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import type { Msg, ServerApi } from "../packages/feature/src/index.ts";
import type { Who } from "../packages/instance/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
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

function pase(o: Record<string, unknown> = {}): string {
  const s = Math.floor(T0 / 1000);
  const carga = { v: 1, iss: "numinia.com", aud: MUNDO, sub: PIA, org: "org-1", perm: ["enter-worlds"], height: 0, roles: [], iat: s, exp: s + 600, ...o };
  const firmado = `${b64(JSON.stringify({ alg: "EdDSA", typ: "numinia-world-pass", kid: KID }))}.${b64(JSON.stringify(carga))}`;
  return `${firmado}.${b64(sign(null, Buffer.from(firmado), par.privateKey))}`;
}

const ID = { vera: "veraveravera", mora: "moramoramora", adela: "adelaadelaad", olga: "olgaolgaolga", omar: "omaromaromar" } as const;
type Opciones = { privado?: boolean; sinAdmin?: boolean; sinPuerta?: boolean };

/** A full room: people already connected, the roles they hold, and every effect written down. */
async function sala(op: Opciones = {}) {
  const guardado = new Map<string, unknown>([[`m:${ID.mora}`, ["moderacion"]], [`m:${ID.adela}`, ["administracion"]]]);
  const gente = new Map<number, Who>(), todo: string[] = [], ticks: (() => void)[] = [], identificar: ((e: number, w: Who) => void)[] = [];
  const oyen = new Map<string, (m: Msg) => unknown>(), agentes: { id: string; nombre: string; rol?: string }[] = [{ id: "bot", nombre: "Bot" }];
  const api = {
    id: "roles",
    store: { get: (k: string) => guardado.get(k), set: (k: string, v: unknown) => { guardado.set(k, structuredClone(v)); todo.push(`set ${k} ${JSON.stringify(v)}`); return true; }, delete: (k: string) => { guardado.delete(k); todo.push(`delete ${k}`); }, keys: () => [...guardado.keys()], purge: () => {} },
    emit: (ev: string, m: Msg) => { todo.push(`emit ${ev} ${JSON.stringify(m)}`); return 1; },
    players: () => [...gente.keys()], who: (e: number) => gente.get(e) ?? null, position: () => ({ x: 1, y: 2, z: 3 }), teletransportar: () => {},
    route: () => {}, retener: () => {}, onPersona: () => {}, onLeave: () => {}, onTick: (fn: () => void) => { ticks.push(fn); },
    onIdentify: (fn: (e: number, w: Who) => void) => { identificar.push(fn); },
    listen: (f: string, ev: string, fn: (m: Msg) => unknown) => { oyen.set(`${f}.${ev}`, fn); },
  } as unknown as ServerApi;
  const puerta = {
    agentes,
    agente: (id: string) => agentes.find((x) => x.id === id),
    anadir: (d: { id: string; nombre: string; rol?: string }) => { todo.push(`puerta anadir ${JSON.stringify(d)}`); agentes.push(d); return null; },
    quitar: (id: string) => { const i = agentes.findIndex((x) => x.id === id); if (i < 0) return "No hay ningún agente con ese id."; agentes.splice(i, 1); todo.push(`puerta quitar ${id}`); return null; },
    esHabitante: (id: string) => id === "guia",
  };
  const roles = crearRoles({
    construir: false, ahora: () => T0, cerrar: (e, motivo) => { todo.push(`cerrar ${e} ${motivo}`); }, log: (l) => { todo.push(`log ${l}`); },
    pase: { ...PASE_HOY, clave: CLAVE, mundo: MUNDO, org: "org-1" }, origen: (e) => `red-${e}`,
    ...(op.sinAdmin ? {} : { admin: ADMIN }), ...(op.sinPuerta ? {} : { puerta: puerta as never }), ...(op.privado ? { privado: true } : {}),
    personas: () => ({ reunir: async () => ({}), guardar: async () => {}, olvidar: async () => {}, quedan: async () => [] }) as never,
  });
  roles.part.setup(api);
  let n = 0;
  const entra = (w: Who | null): number => { const e = ++n; gente.set(e, w ?? (undefined as never)); if (w) for (const f of identificar) f(e, w); return e; };
  const conPase = (token: string): number => { const e = ++n; const who = roles.credencial(e, token, { id: "guestguestgu", nombre: "Invitado" })!; gente.set(e, who); for (const f of identificar) f(e, who); return e; };
  const orden = (e: number, texto: string): void => { todo.push(`orden ${e} ${texto}`); todo.push(`-> ${String(oyen.get("chat.orden")!({ quien: e, texto } as never))}`); };
  const de: Record<string, number> = {};
  de.vera = entra({ id: ID.vera, nombre: "Vera" });
  de.mora = entra({ id: ID.mora, nombre: "Mora" });
  de.adela = entra({ id: ID.adela, nombre: "Adela" });
  de.olga = entra({ id: ID.olga, nombre: "Olga" });
  de.omar = entra({ id: ID.omar, nombre: "Omar" });
  de.bot = entra({ id: "ia-bot", nombre: "Bot · IA" });
  if (!op.sinAdmin) for (const e of [de.olga, de.omar]) orden(e, `dueño ${ADMIN}`);
  de["pia-manda"] = conPase(pase({ perm: ["enter-worlds", "administrator"], height: 2, name: "Pía" }));
  de.pep = conPase(pase({ sub: PEP, name: "Pep" }));
  de["ia-org"] = conPase(pase({ sub: ORG_IA, kind: "agent", state: "activa", name: "Ada", perm: ["enter-worlds", "build-in-worlds", "manage-organization", "administrator"], height: Number.MAX_VALUE }));
  de.nadie = entra(null);
  todo.length = 0;
  return { roles, de, orden, todo, tick: () => { for (const f of ticks) f(); } };
}

const ACTORES = ["vera", "mora", "adela", "olga", "pia-manda", "pep", "bot", "ia-org", "nadie"] as const;
const DIANAS = ["", "Vera", "Mora", "Adela", "Olga", "Omar", "Pía", "Pep", "Bot · IA", "Ada · IA", "Nadie"] as const;
// «{d}» = the target; «olga:» = the owner prepares the ground first and is not counted
const CON_DIANA: string[][] = [
  ["dar {d} Moderación"], ["dar {d} Administración"], ["olga:dar {d} Moderación", "quitar {d} Moderación"],
  ["silenciar {d}"], ["silenciar {d} 9999"], ["olga:silenciar {d}", "hablar {d}"], ["olga:silenciar {d}", "silenciar {d} 0"],
  ["bloquear {d}"], ["bloquear {d}", "desbloquear {d}"], ["denunciar {d} ruido"], ["denunciar {d}"],
  ["echar {d}"], ["vetar {d} spam"], ["vetar {d}"], ["olga:echar {d}", "perdonar {d}"], ["olga:vetar {d} spam", "perdonar {d}"],
  ["escenario {d}"], ["olga:escenario {d}", "escenario quitar {d}"],
];
const SIN_DIANA: string[][] = [
  ["roles"], [`dueño ${ADMIN}`], [`dueno ${ADMIN}`], ["dueño mal"], ["dueño mal", "dueño mal", "dueño mal", `dueño ${ADMIN}`],
  ["escenario"], ["olga:escenario Vera", "escenario"], ["escenario nadie"], ["olga:escenario Vera", "escenario nadie"],
  ["olga:denunciar Vera ruido", "denuncias"], ["denuncias"], ["denunciar Olga a", "denunciar Vera b"],
  ["solo-miembros"], ["solo-miembros sí"], ["solo-miembros no"], ["construir"], ["construir todos"], ["construir nadie"],
  ["ia-ajeno"], ["ia-ajeno sí"], ["ia-ajeno no"], ["voz"], ["voz no"], ["voz sí"],
  ["agente"], ["agentes lista"], ["agente añadir nuevo El Nuevo ed25519:abc Moderación"], ["agente añadir guia Guía ed25519:abc"], ["agente añadir mal"],
  ["agente añadir n2 N ed25519:abc NoExiste"], ["agente quitar bot"], ["agente quitar guia"], ["agente quitar nadie"], ["agente quitar"], ["agente otra"],
  ["nombre"], ["nombre Zoe"], ["nombre Zoe · IA"], ["aparecer"], ["aparecer aquí"], ["aparecer quitar"], ["aparecer aquí", "aparecer quitar"],
  ["chat"], ["chat borrar"], ["no-existe"],
];
const VARIANTES: [string, Opciones, string[][]][] = [
  ["privado", { privado: true }, [["solo-miembros"], ["solo-miembros sí"], ["solo-miembros no"]]],
  ["sin código ni puerta", { sinAdmin: true, sinPuerta: true }, [[`dueño ${ADMIN}`], ["agente"], ["agente quitar bot"]]],
];

const CODIGOS: [RegExp, string][] = [
  [/^No tienes permiso/, "sin-permiso"], [/^Esa persona está a tu altura/, "altura"], [/^Primero hace falta/, "quien-eres"],
  [/^Una IA/, "ia"], [/^Solo el dueño/, "solo-dueño"], [/^Solo quien modera/, "solo-modera"], [/^No veo a nadie/, "no-veo"], [/^¿A quién\?/, "a-quien"],
  [/^Eso no te lo puedes/, "a-ti"], [/^Los roles de .* vienen de su pase/, "de-pase"], [/^Ese no es el código/, "codigo-mal"],
  [/^Demasiados intentos/, "pausa"], [/^Este servidor no tiene/, "no-hay"],
];
/** What the actor heard (a refusal by its code, anything else «ok») and what the order changed. */
async function celda(actor: string, pasos: string[], diana: string, op: Opciones, huella: { update(s: string): unknown }): Promise<string> {
  const W = await sala(op), yo = W.de[actor];
  let desde = 0;
  for (const p of pasos) {
    const texto = p.replaceAll("{d}", diana).trim();
    if (texto.startsWith("olga:")) { W.orden(W.de.olga, texto.slice(5)); desde = W.todo.length; } else W.orden(yo, texto);
  }
  W.tick();
  await new Promise((r) => setImmediate(r));
  huella.update(`${actor} ${pasos.join(";")} ${diana}\n${W.todo.join("\n").replace(/mis-datos\/[\w-]+/g, "mis-datos/…")}\n`);
  const mios = W.todo.slice(desde);
  const oido = mios.filter((x) => x.startsWith(`emit aviso {"quien":${yo},`)).map((x) => { const t = (JSON.parse(x.slice("emit aviso ".length)) as { texto: string }).texto; return CODIGOS.find(([r]) => r.test(t))?.[1] ?? "ok"; });
  const hecho = mios.flatMap((x) => {
    const m = /^(set|delete|puerta \w+|emit|cerrar) (\S+)/.exec(x);
    if (!m || m[2] === "aviso") return [];
    return [m[1] === "cerrar" ? "cerrar" : m[1] === "emit" ? m[2] : `${m[1]} ${m[2].replace(/:.*/, "")}`];
  });
  return `${[...new Set(oido)].join("+") || "-"}${hecho.length ? `{${[...new Set(hecho)].join(",")}}` : ""}`;
}

async function tabla(): Promise<{ filas: Record<string, string>; digest: string }> {
  const filas: Record<string, string> = {}, huella = createHash("sha256");
  for (const actor of ACTORES) {
    for (const pasos of CON_DIANA) {
      const fila: string[] = [];
      for (const d of DIANAS) fila.push(await celda(actor, pasos, d, {}, huella));
      filas[`${actor} /${pasos.at(-1)}${pasos.length > 1 ? ` after /${pasos[0]}` : ""}`] = fila.join(" | ");
    }
    const fila: string[] = [];
    for (const pasos of SIN_DIANA) fila.push(await celda(actor, pasos, "", {}, huella));
    filas[`${actor} others`] = fila.join(" | ");
    for (const [nombre, op, lista] of VARIANTES) {
      const v: string[] = [];
      for (const pasos of lista) v.push(await celda(actor, pasos, "", op, huella));
      filas[`${actor} ${nombre}`] = v.join(" | ");
    }
  }
  return { filas, digest: huella.digest("hex") };
}

const ESPERADO: Record<string, string> = {
  "vera /dar {d} Moderación": "no-veo | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | ia | no-veo",
  "vera /dar {d} Administración": "no-veo | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | ia | no-veo",
  "vera /quitar {d} Moderación after /olga:dar {d} Moderación": "no-veo | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | ia | no-veo",
  "vera /silenciar {d}": "a-quien | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "vera /silenciar {d} 9999": "no-veo | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "vera /hablar {d} after /olga:silenciar {d}": "a-quien | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "vera /silenciar {d} 0 after /olga:silenciar {d}": "no-veo | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "vera /bloquear {d}": "a-quien | a-ti | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | no-veo",
  "vera /desbloquear {d} after /bloquear {d}": "a-quien | a-ti | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | no-veo",
  "vera /denunciar {d} ruido": "no-veo | a-ti | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | no-veo",
  "vera /denunciar {d}": "a-quien | a-ti | ok | ok | ok | ok | ok | ok | ok | ok | no-veo",
  "vera /echar {d}": "a-quien | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "vera /vetar {d} spam": "no-veo | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "vera /vetar {d}": "a-quien | a-ti | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "vera /perdonar {d} after /olga:echar {d}": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "vera /perdonar {d} after /olga:vetar {d} spam": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "vera /escenario {d}": "ok | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "vera /escenario quitar {d} after /olga:escenario {d}": "sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "vera others": "ok | ok{set duenos,cambio} | ok{set duenos,cambio} | codigo-mal | codigo-mal+pausa | ok | ok | sin-permiso | sin-permiso | solo-modera | solo-modera | ok+a-ti{set denuncias} | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | solo-dueño | solo-dueño | solo-dueño | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | ok | ok{set n,nombreCambiado} | ok | ok | ok{set ap} | ok | ok{set ap,delete ap} | sin-permiso | sin-permiso | -",
  "vera privado": "sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar}",
  "vera sin código ni puerta": "no-hay | sin-permiso | sin-permiso",
  "mora /dar {d} Moderación": "no-veo | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | ia | no-veo",
  "mora /dar {d} Administración": "no-veo | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | ia | no-veo",
  "mora /quitar {d} Moderación after /olga:dar {d} Moderación": "no-veo | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | ia | no-veo",
  "mora /silenciar {d}": "a-quien | ok{set silencios,silencio} | a-ti | altura | altura | altura | altura | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | no-veo",
  "mora /silenciar {d} 9999": "no-veo | ok | a-ti | altura | altura | altura | altura | ok | ok | ok | no-veo",
  "mora /hablar {d} after /olga:silenciar {d}": "a-quien | ok{set silencios,silencio} | a-ti | altura | altura | altura | altura | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | no-veo",
  "mora /silenciar {d} 0 after /olga:silenciar {d}": "no-veo | ok{set silencios,silencio} | a-ti | altura | altura | altura | altura | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | no-veo",
  "mora /bloquear {d}": "a-quien | ok{set b,bloqueo} | a-ti | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | no-veo",
  "mora /desbloquear {d} after /bloquear {d}": "a-quien | ok{set b,bloqueo,delete b} | a-ti | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | no-veo",
  "mora /denunciar {d} ruido": "no-veo | ok{set denuncias} | a-ti | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | no-veo",
  "mora /denunciar {d}": "a-quien | ok | a-ti | ok | ok | ok | ok | ok | ok | ok | no-veo",
  "mora /echar {d}": "a-quien | ok{echado,cerrar} | a-ti | altura | altura | altura | altura | ok{echado,cerrar} | ok{echado,cerrar} | ok{echado,cerrar} | no-veo",
  "mora /vetar {d} spam": "no-veo | ok{set veto,echado,cerrar} | a-ti | altura | altura | altura | altura | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | no-veo",
  "mora /vetar {d}": "a-quien | ok | a-ti | altura | altura | altura | altura | ok | ok | ok | no-veo",
  "mora /perdonar {d} after /olga:echar {d}": "ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok | ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok",
  "mora /perdonar {d} after /olga:vetar {d} spam": "ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok | ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok",
  "mora /escenario {d}": "ok | ok | ok | ok | ok | ok | ok | ok | ia | ia | ok",
  "mora /escenario quitar {d} after /olga:escenario {d}": "a-quien | ok | ok | ok | ok | ok | ok | ok | ok | ok | no-veo",
  "mora others": "ok | ok{set duenos,cambio} | ok{set duenos,cambio} | codigo-mal | codigo-mal+pausa | ok | ok | ok | ok | ok | ok | ok{set denuncias} | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | solo-dueño | solo-dueño | solo-dueño | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | ok | ok{set n,nombreCambiado} | ok | ok | ok{set ap} | ok | ok{set ap,delete ap} | sin-permiso | sin-permiso | -",
  "mora privado": "sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar}",
  "mora sin código ni puerta": "no-hay | sin-permiso | sin-permiso",
  "adela /dar {d} Moderación": "no-veo | ok{set m,cambio} | ok | a-ti | ok | ok | de-pase | de-pase | ia | ia | no-veo",
  "adela /dar {d} Administración": "no-veo | ok | ok | a-ti | ok | ok | de-pase | de-pase | ia | ia | no-veo",
  "adela /quitar {d} Moderación after /olga:dar {d} Moderación": "no-veo | ok{delete m,cambio} | ok{delete m,cambio} | a-ti | ok | ok | de-pase | de-pase | ia | ia | no-veo",
  "adela /silenciar {d}": "a-quien | ok{set silencios,silencio} | ok{set silencios,silencio} | a-ti | altura | altura | altura | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | no-veo",
  "adela /silenciar {d} 9999": "no-veo | ok | ok | a-ti | altura | altura | altura | ok | ok | ok | no-veo",
  "adela /hablar {d} after /olga:silenciar {d}": "a-quien | ok{set silencios,silencio} | ok{set silencios,silencio} | a-ti | altura | altura | altura | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | no-veo",
  "adela /silenciar {d} 0 after /olga:silenciar {d}": "no-veo | ok{set silencios,silencio} | ok{set silencios,silencio} | a-ti | altura | altura | altura | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | no-veo",
  "adela /bloquear {d}": "a-quien | ok{set b,bloqueo} | ok{set b,bloqueo} | a-ti | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | no-veo",
  "adela /desbloquear {d} after /bloquear {d}": "a-quien | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | a-ti | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | no-veo",
  "adela /denunciar {d} ruido": "no-veo | ok{set denuncias} | ok{set denuncias} | a-ti | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | no-veo",
  "adela /denunciar {d}": "a-quien | ok | ok | a-ti | ok | ok | ok | ok | ok | ok | no-veo",
  "adela /echar {d}": "a-quien | ok{echado,cerrar} | ok{echado,cerrar} | a-ti | altura | altura | altura | ok{echado,cerrar} | ok{echado,cerrar} | ok{echado,cerrar} | no-veo",
  "adela /vetar {d} spam": "no-veo | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | a-ti | altura | altura | altura | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | no-veo",
  "adela /vetar {d}": "a-quien | ok | ok | a-ti | altura | altura | altura | ok | ok | ok | no-veo",
  "adela /perdonar {d} after /olga:echar {d}": "ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok | ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok",
  "adela /perdonar {d} after /olga:vetar {d} spam": "ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok | ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok",
  "adela /escenario {d}": "ok | ok | ok | ok | ok | ok | ok | ok | ia | ia | ok",
  "adela /escenario quitar {d} after /olga:escenario {d}": "a-quien | ok | ok | ok | ok | ok | ok | ok | ok | ok | no-veo",
  "adela others": "ok | ok{set duenos,cambio} | ok{set duenos,cambio} | codigo-mal | codigo-mal+pausa | ok | ok | ok | ok | ok | ok | ok{set denuncias} | ok | ok{set config} | ok{set config} | ok | ok{set roles,cambio} | ok{set roles,cambio} | solo-dueño | solo-dueño | solo-dueño | ok | ok{set config} | ok{set config} | ok | ok | ok{puerta anadir {\"formato\"} | ok | ok | ok | ok{puerta quitar bot,cerrar} | ok | ok | ok | ok | ok | ok{set n,nombreCambiado} | ok | ok | ok{set ap} | ok | ok{set ap,delete ap} | ok | ok{borrarHistorial} | -",
  "adela privado": "ok{cerrar} | ok{set config,cerrar} | ok{cerrar}",
  "adela sin código ni puerta": "no-hay | no-hay | no-hay",
  "olga /dar {d} Moderación": "no-veo | ok{set m,cambio} | ok | ok{set m,cambio} | a-ti | ok | de-pase | de-pase | ia | ia | no-veo",
  "olga /dar {d} Administración": "no-veo | ok{set m,cambio} | ok{set m,cambio} | ok | a-ti | ok | de-pase | de-pase | ia | ia | no-veo",
  "olga /quitar {d} Moderación after /olga:dar {d} Moderación": "no-veo | ok{delete m,cambio} | ok{delete m,cambio} | ok{set m,cambio} | a-ti | ok | de-pase | de-pase | ia | ia | no-veo",
  "olga /silenciar {d}": "a-quien | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | a-ti | altura | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | no-veo",
  "olga /silenciar {d} 9999": "no-veo | ok | ok | ok | a-ti | altura | ok | ok | ok | ok | no-veo",
  "olga /hablar {d} after /olga:silenciar {d}": "a-quien | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | a-ti | altura | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | no-veo",
  "olga /silenciar {d} 0 after /olga:silenciar {d}": "no-veo | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | a-ti | altura | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | ok{set silencios,silencio} | no-veo",
  "olga /bloquear {d}": "a-quien | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | a-ti | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | no-veo",
  "olga /desbloquear {d} after /bloquear {d}": "a-quien | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | a-ti | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | no-veo",
  "olga /denunciar {d} ruido": "no-veo | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | a-ti | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | no-veo",
  "olga /denunciar {d}": "a-quien | ok | ok | ok | a-ti | ok | ok | ok | ok | ok | no-veo",
  "olga /echar {d}": "a-quien | ok{echado,cerrar} | ok{echado,cerrar} | ok{echado,cerrar} | a-ti | altura | ok{echado,cerrar} | ok{echado,cerrar} | ok{echado,cerrar} | ok{echado,cerrar} | no-veo",
  "olga /vetar {d} spam": "no-veo | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | a-ti | altura | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | ok{set veto,echado,cerrar} | no-veo",
  "olga /vetar {d}": "a-quien | ok | ok | ok | a-ti | altura | ok | ok | ok | ok | no-veo",
  "olga /perdonar {d} after /olga:echar {d}": "ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok | ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok",
  "olga /perdonar {d} after /olga:vetar {d} spam": "ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok | ok | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok{delete veto,cerrar} | ok",
  "olga /escenario {d}": "ok | ok | ok | ok | ok | ok | ok | ok | ia | ia | ok",
  "olga /escenario quitar {d} after /olga:escenario {d}": "a-quien | ok | ok | ok | ok | ok | ok | ok | ok | ok | no-veo",
  "olga others": "ok | ok{set duenos,cambio} | ok{set duenos,cambio} | codigo-mal | codigo-mal+pausa | ok | ok | ok | ok | ok | ok | a-ti+ok{set denuncias} | ok | ok{set config} | ok{set config} | ok | ok{set roles,cambio} | ok{set roles,cambio} | ok | ok{set config} | ok{set config} | ok | ok{set config} | ok{set config} | ok | ok | ok{puerta anadir {\"formato\"} | ok | ok | ok | ok{puerta quitar bot,cerrar} | ok | ok | ok | ok | ok | ok{set n,nombreCambiado} | ok | ok | ok{set ap} | ok | ok{set ap,delete ap} | ok | ok{borrarHistorial} | -",
  "olga privado": "ok{cerrar} | ok{set config,cerrar} | ok{cerrar}",
  "olga sin código ni puerta": "no-hay | sin-permiso | sin-permiso",
  "pia-manda /dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | de-pase | ia | ia | no-veo",
  "pia-manda /dar {d} Administración": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | de-pase | ia | ia | no-veo",
  "pia-manda /quitar {d} Moderación after /olga:dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | de-pase | ia | ia | no-veo",
  "pia-manda /silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "pia-manda /silenciar {d} 9999": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "pia-manda /hablar {d} after /olga:silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "pia-manda /silenciar {d} 0 after /olga:silenciar {d}": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "pia-manda /bloquear {d}": "a-quien | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | a-ti | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | no-veo",
  "pia-manda /desbloquear {d} after /bloquear {d}": "a-quien | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | a-ti | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | no-veo",
  "pia-manda /denunciar {d} ruido": "no-veo | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | a-ti | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | no-veo",
  "pia-manda /denunciar {d}": "a-quien | ok | ok | ok | ok | ok | a-ti | ok | ok | ok | no-veo",
  "pia-manda /echar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "pia-manda /vetar {d} spam": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "pia-manda /vetar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "pia-manda /perdonar {d} after /olga:echar {d}": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "pia-manda /perdonar {d} after /olga:vetar {d} spam": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "pia-manda /escenario {d}": "ok | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "pia-manda /escenario quitar {d} after /olga:escenario {d}": "sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "pia-manda others": "ok | ok{set duenos,cambio} | ok{set duenos,cambio} | codigo-mal | codigo-mal+pausa | ok | ok | sin-permiso | sin-permiso | solo-modera | solo-modera | ok{set denuncias} | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | solo-dueño | solo-dueño | solo-dueño | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | ok | ok{set n,nombreCambiado} | ok | ok | ok{set ap} | ok | ok{set ap,delete ap} | sin-permiso | sin-permiso | -",
  "pia-manda privado": "sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar}",
  "pia-manda sin código ni puerta": "no-hay | sin-permiso | sin-permiso",
  "pep /dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | a-ti | ia | ia | no-veo",
  "pep /dar {d} Administración": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | a-ti | ia | ia | no-veo",
  "pep /quitar {d} Moderación after /olga:dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | a-ti | ia | ia | no-veo",
  "pep /silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | no-veo",
  "pep /silenciar {d} 9999": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | no-veo",
  "pep /hablar {d} after /olga:silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | no-veo",
  "pep /silenciar {d} 0 after /olga:silenciar {d}": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | no-veo",
  "pep /bloquear {d}": "a-quien | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | a-ti | ok{set b,bloqueo} | ok{set b,bloqueo} | no-veo",
  "pep /desbloquear {d} after /bloquear {d}": "a-quien | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | a-ti | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | no-veo",
  "pep /denunciar {d} ruido": "no-veo | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | a-ti | ok{set denuncias} | ok{set denuncias} | no-veo",
  "pep /denunciar {d}": "a-quien | ok | ok | ok | ok | ok | ok | a-ti | ok | ok | no-veo",
  "pep /echar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | no-veo",
  "pep /vetar {d} spam": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | no-veo",
  "pep /vetar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | sin-permiso | no-veo",
  "pep /perdonar {d} after /olga:echar {d}": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "pep /perdonar {d} after /olga:vetar {d} spam": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "pep /escenario {d}": "ok | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "pep /escenario quitar {d} after /olga:escenario {d}": "sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "pep others": "ok | ok{set duenos,cambio} | ok{set duenos,cambio} | codigo-mal | codigo-mal+pausa | ok | ok | sin-permiso | sin-permiso | solo-modera | solo-modera | ok{set denuncias} | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | solo-dueño | solo-dueño | solo-dueño | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | ok | ok{set n,nombreCambiado} | ok | ok | ok{set ap} | ok | ok{set ap,delete ap} | sin-permiso | sin-permiso | -",
  "pep privado": "sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar}",
  "pep sin código ni puerta": "no-hay | sin-permiso | sin-permiso",
  "bot /dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | a-ti | ia | no-veo",
  "bot /dar {d} Administración": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | a-ti | ia | no-veo",
  "bot /quitar {d} Moderación after /olga:dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | a-ti | ia | no-veo",
  "bot /silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | no-veo",
  "bot /silenciar {d} 9999": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | no-veo",
  "bot /hablar {d} after /olga:silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | no-veo",
  "bot /silenciar {d} 0 after /olga:silenciar {d}": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | no-veo",
  "bot /bloquear {d}": "a-quien | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | a-ti | ok{set b,bloqueo} | no-veo",
  "bot /desbloquear {d} after /bloquear {d}": "a-quien | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | a-ti | ok{set b,bloqueo,delete b} | no-veo",
  "bot /denunciar {d} ruido": "no-veo | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | a-ti | ok{set denuncias} | no-veo",
  "bot /denunciar {d}": "a-quien | ok | ok | ok | ok | ok | ok | ok | a-ti | ok | no-veo",
  "bot /echar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | no-veo",
  "bot /vetar {d} spam": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | no-veo",
  "bot /vetar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | sin-permiso | no-veo",
  "bot /perdonar {d} after /olga:echar {d}": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "bot /perdonar {d} after /olga:vetar {d} spam": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "bot /escenario {d}": "ok | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "bot /escenario quitar {d} after /olga:escenario {d}": "sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "bot others": "ok | quien-eres | quien-eres | quien-eres | quien-eres | ok | ok | sin-permiso | sin-permiso | solo-modera | solo-modera | ok{set denuncias} | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | solo-dueño | solo-dueño | solo-dueño | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | ia | ia | ia | ia | ia | ia | ia | sin-permiso | sin-permiso | -",
  "bot privado": "sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar}",
  "bot sin código ni puerta": "quien-eres | sin-permiso | sin-permiso",
  "ia-org /dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | a-ti | no-veo",
  "ia-org /dar {d} Administración": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | a-ti | no-veo",
  "ia-org /quitar {d} Moderación after /olga:dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | a-ti | no-veo",
  "ia-org /silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | no-veo",
  "ia-org /silenciar {d} 9999": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | no-veo",
  "ia-org /hablar {d} after /olga:silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | no-veo",
  "ia-org /silenciar {d} 0 after /olga:silenciar {d}": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | no-veo",
  "ia-org /bloquear {d}": "a-quien | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | ok{set b,bloqueo} | a-ti | no-veo",
  "ia-org /desbloquear {d} after /bloquear {d}": "a-quien | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | ok{set b,bloqueo,delete b} | a-ti | no-veo",
  "ia-org /denunciar {d} ruido": "no-veo | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | ok{set denuncias} | a-ti | no-veo",
  "ia-org /denunciar {d}": "a-quien | ok | ok | ok | ok | ok | ok | ok | ok | a-ti | no-veo",
  "ia-org /echar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | no-veo",
  "ia-org /vetar {d} spam": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | no-veo",
  "ia-org /vetar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | a-ti | no-veo",
  "ia-org /perdonar {d} after /olga:echar {d}": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "ia-org /perdonar {d} after /olga:vetar {d} spam": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "ia-org /escenario {d}": "ok | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "ia-org /escenario quitar {d} after /olga:escenario {d}": "sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "ia-org others": "ok | quien-eres | quien-eres | quien-eres | quien-eres | ok | ok | sin-permiso | sin-permiso | solo-modera | solo-modera | ok{set denuncias} | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | solo-dueño | solo-dueño | solo-dueño | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | ia | ia | ia | ia | ia | ia | ia | sin-permiso | sin-permiso | -",
  "ia-org privado": "sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar}",
  "ia-org sin código ni puerta": "quien-eres | sin-permiso | sin-permiso",
  "nadie /dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | ia | no-veo",
  "nadie /dar {d} Administración": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | ia | no-veo",
  "nadie /quitar {d} Moderación after /olga:dar {d} Moderación": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | de-pase | de-pase | ia | ia | no-veo",
  "nadie /silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "nadie /silenciar {d} 9999": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "nadie /hablar {d} after /olga:silenciar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "nadie /silenciar {d} 0 after /olga:silenciar {d}": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "nadie /bloquear {d}": "quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres",
  "nadie /desbloquear {d} after /bloquear {d}": "quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres",
  "nadie /denunciar {d} ruido": "quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres",
  "nadie /denunciar {d}": "quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres",
  "nadie /echar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "nadie /vetar {d} spam": "no-veo | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "nadie /vetar {d}": "a-quien | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | no-veo",
  "nadie /perdonar {d} after /olga:echar {d}": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "nadie /perdonar {d} after /olga:vetar {d} spam": "sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso | sin-permiso | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso",
  "nadie /escenario {d}": "ok | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "nadie /escenario quitar {d} after /olga:escenario {d}": "sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso",
  "nadie others": "ok | quien-eres | quien-eres | quien-eres | quien-eres | ok | ok | sin-permiso | sin-permiso | solo-modera | solo-modera | quien-eres | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | solo-dueño | solo-dueño | solo-dueño | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | sin-permiso | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | quien-eres | sin-permiso | sin-permiso | -",
  "nadie privado": "sin-permiso{cerrar} | sin-permiso{cerrar} | sin-permiso{cerrar}",
  "nadie sin código ni puerta": "quien-eres | sin-permiso | sin-permiso",
};

test("the chat orders: every actor, order and target is allowed or refused as pinned, word for word", async () => {
  const { filas, digest } = await tabla();
  assert.deepEqual(filas, ESPERADO);
  // D-186 lengthened the help line, which the 300-byte notice cuts; nothing else changed (before: 1793c047…3294fa0e88).
  assert.equal(digest, "39e9e447018d84efeba47b2995f22a9980077e8333d33a0bc55c79d803dffbbd");
});
