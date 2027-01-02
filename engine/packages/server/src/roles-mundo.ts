// roles-mundo (H3): the roles of ONE world, kept by the server, and the chat orders that change them. The rules are
// numinia.com's (roles.ts); here they are stored (the feature's store: datos/roles.json(l), so they travel in the
// world's zip), asked by every permission check (`puede`, the same one api.puede, uploads and objetos use) and changed
// by orders typed in the chat (`/…`, which nobody else reads: features/chat):
//   /roles                          what you are and may do here, and the world's roles
//   /dueño <código>                 become an owner with the administration code (MOTOR_ADMIN; 3 tries per 10 min, counted with /mundo and /apps)
//   /dar <persona> <rol>            /quitar <persona> <rol>        (manage-roles, only below your own height)
//   /silenciar <persona> [minutos]  (mute-members: chat AND voice; stored, survives a restart; 0 = lift it)
//   /hablar <persona>               (mute-members: the same as /silenciar <persona> 0)
//   /bloquear <persona>             (anyone: YOU stop reading and hearing that person; the rest still do; stored by identity)
//   /desbloquear <persona>          (anyone: read and hear them again)
//   /denunciar <persona> <motivo>   (anyone: tells whoever moderates, connected now, and keeps it for them; one a minute)
//   /denuncias                      (mute-, remove- or ban-members: the last reports, newest first)
//   /echar <persona>                (remove-members; 10 min out)
//   /vetar <persona> <motivo>       (ban-members, for good)        /perdonar <nombre> (ban-members: lifts both)
//   /mis-datos · /borrar-mis-datos  (anybody, their own: a private address with the JSON; the erase asks for «sí»)
//   /datos-de · /borrar-datos-de <persona o id>   (who runs the world; an AI never. Bans and silences keep a one-way mark)
//   /solo-miembros sí|no            (manage-organization: visitors stay out)
//   /ia-ajeno sí|no                 (the OWNER only: may AIs change objects, elements, wires, adventure files and the environment that are not theirs? default no)
//   /ia-sin-confirmar sí|no         (the OWNER only: may AIs do what cannot be undone without a person's yes? default no; ia-confirma.ts)
//   /confirmar <n> · /denegar <n>   (a person who could do it by hand: the answer to what an AI asked for and cannot be undone)
//   /construir todos|nadie          (manage-organization: «build-in-worlds» of @todos, so visitors and AIs build or not)
//   /voz sí|no                      (manage-organization: the microphones are relayed or not; at once, no restart)
//   /escenario [<persona> | quitar <persona> | nadie]   (manage-rituals, M17: whoever is on stage is heard by everyone,
//                                   unpanned; the list is open to all; memory only — an event is live, not a setting)
//   /agente añadir <id> <nombre…> <clave> [rol]   /agente quitar <id>   /agente   (manage-organization: the outside
//                                   AIs this world lets in, ADR-080 — writes/deletes aventura/agentes/<id>.json; puerta.ts)
// An AI (an inhabitant «ia-<id>» or an outside agent) is never a member nor an owner: its permissions are its role's
// (an outside agent's `rol`, else @todos) INTERSECTED with enter + build — AIs never moderate, never manage roles or
// settings, never download the world. It stands at the base height, so any moderator can act on it.
// File over app (numinia-archive ADR-074): what this world IS lives in its store, not in the environment. MOTOR_CONSTRUIR
// and MOTOR_VOZ only SEED a world that never stored that choice (its first start; the log says so once); from then on
// a restart with another value changes nothing — an owner changes it with the orders above, and it travels in the zip.
// <persona> = the name over their head, as it is written. Without a numinia.com pass (H3b, pase.ts) a person here is a guest
// id: someone who clears their browser comes back as a new guest — a ban holds the identity, not the human. For HERENCIA_MIN
// after it (A05-M4, origen.ts), an identity born at the address of the banned, taken out or silenced person inherits it; one
// that already existed there does not. /perdonar and /hablar (or /silenciar … 0) lift it for the heirs too. With a pass the
// person is their numinia.com id (`sub`, opaque): same person on every device, and the pass's permissions/height/roles
// REPLACE what this world holds for them (owners by /dueño stay owners).
// The orders themselves live in roles-ordenes.ts; passes in roles-pases.ts; a person's data (take it, erase it) in roles-datos-persona.ts.
// It is a server-side feature built inside packages/server (it needs the server's hands: close a connection, the
// administration code); it tells other features through server-only events: chat hears «aviso» (an answer only for
// that person), «silencio» and «bloqueo» (F1: who stopped reading whom); objetos hears «cambio» and re-sends who may build.
// Voice (F1): the instance asks `oye(de, a)` before relaying each voice frame to each listener, so a silenced person is
// not heard by anyone and a blocked one not by who blocked them. The world's roles decide; pages only see the result.
import { vozDe } from "./idioma-salida.ts";
import { createHash } from "node:crypto";
import { defineFeature, serverPart } from "../../feature/src/index.ts";
import type { ServerApi, ServerPart } from "../../feature/src/index.ts";
import type { Who } from "../../instance/src/index.ts";
import { ACCION_PERMISO, ACCION_TEXTO, acceso, BASE, esBase, plantilla, porDebajo, rolPorNombre, tiene, validarRoles } from "./roles.ts";
import type { Acceso, Accion, Miembro, Permiso, Rol } from "./roles.ts";
import { FORMAS_BURBUJA, FRASE_MAX, RADIO_MAX_M, RADIO_MIN_M, VISIBLES_BURBUJA, EMISOR_DEFECTO } from "./pase.ts";
import type { ConfigPase, EstadoIA, IABloque } from "./pase.ts";
import { textoPrivado } from "./privado.ts";
import { AGENTE } from "./aventura.ts";
import { MARCA_IA } from "../../instance/src/identidad.ts";
import type { Puerta } from "./puerta.ts";
import type { Personas } from "./personas.ts";
import { comprobadorAdmin } from "./secret.ts";
import { crearConfirmaciones } from "./ia-confirma.ts";
import { crearFrenoAdmin, FRENO_ADMIN_MAX, FRENO_ADMIN_VENTANA_MS, type Freno } from "./freno.ts";
import { crearHerencia } from "./origen.ts";
import { crearPases } from "./roles-pases.ts";
import { marcaDe, montarDatosPersona } from "./roles-datos-persona.ts";
import { cortar, crearOrdenes, DENUNCIAS_MAX, NOMBRE_PROPIO_MAX, SILENCIO_MAX_MIN } from "./roles-ordenes.ts";
import type { AjustesRoles } from "./roles-ordenes.ts";

export { RENOVAR_MIN_MS } from "./roles-pases.ts";
export { DATOS_CONFIRMAR_MIN, DATOS_ENLACE_MIN, marcaDe } from "./roles-datos-persona.ts";
export { DENUNCIA_PAUSA_MS, DENUNCIAS_MAX, DENUNCIAS_VER, ECHADO_MIN, NOMBRE_PROPIO_MAX, SILENCIO_MAX_MIN, SILENCIO_MIN } from "./roles-ordenes.ts";

export const BLOQUEOS_MAX = 200;       // people one person may block (limits.json `blocks_per_person`)
export const INTENTOS = FRENO_ADMIN_MAX;             // wrong administration codes per origin address before a pause
export const INTENTOS_PAUSA_MIN = FRENO_ADMIN_VENTANA_MS / 60_000;
export const AVISO_MAX = 300;          // bytes (chat's AVISO_MAX)

const quien = { kind: "int", min: 0, max: 65535 } as const;
export const rolesFeature = defineFeature({
  id: "roles",
  version: 1,
  level: "base",
  describe: "Roles del mundo, los mismos que numinia.com (STD-052): @todos, Moderación, Administración y dueños. Se cambian con órdenes en el chat (/roles para verlas).",
  events: {
    aviso: { describe: "Respuesta a una orden de roles, solo para quien la escribió (el chat la muestra).", fields: { quien, texto: { kind: "text", maxBytes: AVISO_MAX } }, announce: "silent" },
    silencio: { describe: "Alguien queda en silencio en el chat y la voz tantos segundos (0 = vuelve a hablar).", fields: { quien, segundos: { kind: "int", min: 0, max: SILENCIO_MAX_MIN * 60 } }, announce: "silent" },
    bloqueo: { describe: "F1: `quien` deja de leer (si = 1) o vuelve a leer (si = 0) lo que dice `a`; el chat no le reenvía sus líneas.", fields: { quien, a: quien, si: { kind: "int", min: 0, max: 1 } }, announce: "silent" },
    cambio: { describe: "Lo que alguien puede hacer ha cambiado (un rol, un dueño): objetos vuelve a decirle si construye.", fields: { quien }, announce: "silent" },
    nombreCambiado: { describe: "H3c: alguien se ha puesto otro nombre con /nombre (o vuelve a entrar con uno guardado); el chat lo usa sobre su cabeza y en lo que diga.", fields: { quien, nombre: { kind: "text", maxBytes: NOMBRE_PROPIO_MAX } }, announce: "silent" },
    ia: { describe: "ia-visible S3 (solo en el servidor): lo público de una IA conectada — su estado, quién responde por ella (comunidad y nombre o cartera corta, vacíos si el pase no lo dice) si sus roles la dejan construir ahora y qué avatar de la casa lleva (`cuerpo`: su índice, -1 = el robot de la casa) o, si es un habitante con `apariencia`, su propio .glb (`cuerpoSha`: sha256; `cuerpoEscala`). Al identificarse y cuando un pase nuevo lo cambia; la función «ia» lo publica a las páginas.", fields: { quien, estado: { kind: "enum", values: ["activa", "dormida"] }, comunidad: { kind: "text", maxBytes: 160 }, nombre: { kind: "text", maxBytes: 160 }, cartera: { kind: "text", maxBytes: 12 }, construye: { kind: "bool" }, cuerpo: { kind: "int", min: -1, max: 999 }, cuerpoSha: { kind: "text", maxBytes: 64, default: "" }, cuerpoEscala: { kind: "fixed", min: 0.05, max: 50, step: 0.01, default: 1 }, cuerpoObjeto: { kind: "text", maxBytes: 60, default: "" } }, announce: "silent" },
    echado: { describe: "Un moderador acaba de echar o vetar a esta persona (su id de invitado): features/baculo le quita el báculo al instante. Solo en el servidor.", fields: { persona: { kind: "text", maxBytes: 80 } }, announce: "silent" },
    iaBurbuja: { describe: "ia-llamar S8 (solo en el servidor): la burbuja de acción de una IA conectada — forma, radio (m) y cuándo se dibuja — la del bloque `ia` de su pase o la de la casa (esfera, 4 m, al-acercarte). Al identificarse y cuando un pase nuevo la cambia; la función «burbuja» la publica y decide quién está dentro.", fields: { quien, forma: { kind: "enum", values: FORMAS_BURBUJA }, radio: { kind: "int", min: RADIO_MIN_M, max: RADIO_MAX_M }, visible: { kind: "enum", values: VISIBLES_BURBUJA } }, announce: "silent" },
    iaLlamada: { describe: "ia-llamar S10 (solo en el servidor): cómo se llama a una IA conectada — por su nombre, con /nombre, con el botón, solo desde dentro de su burbuja y su frase clave — la del bloque `ia.llamada` de su pase o la de la casa (nombre, barra y botón sí; solo desde dentro sí; sin frase). Al identificarse y cuando un pase nuevo la cambia; la función «llamar» la publica y decide a quién llega cada llamada.", fields: { quien, nombre: { kind: "bool" }, barra: { kind: "bool" }, boton: { kind: "bool" }, soloDentro: { kind: "bool" }, frase: { kind: "text", maxBytes: FRASE_MAX * 4 } }, announce: "silent" },
    borrarHistorial: { describe: "H3c: /chat borrar; el chat vacía el historial de la zona (quien entre después ya no lo ve).", fields: {}, announce: "silent" },
  },
  store: { describe: "Los roles del mundo (forma de STD-052, con si @todos construye), quién tiene cada uno, los dueños, los vetados, los silenciados (hasta cuándo), a quién ha bloqueado cada persona, los avisos para moderación (/denunciar, los últimos 100) y sus ajustes (config: solo para miembros, voz).", personas: ["m:<id>", "b:<id>", "n:<id>", "ap:<id>", "veto:<id>", "b:*", "veto:*", "duenos", "silencios", "denuncias"] },
});

export type OpcionesRoles = {
  idioma?: string;                                     // the world's language: what reaches a client is said in it (idioma-salida.ts)
  construir: boolean;                                  // --construir todos (MOTOR_CONSTRUIR): «build-in-worlds» in @todos, only for a world that never stored its roles
  voz?: boolean;                                       // MOTOR_VOZ (default on): microphones relayed, only for a world that never stored it
  admin?: string;                                      // the administration code; under ADMIN_MIN characters = /dueño answers that there is none
  freno?: Freno; // the server's one brake for the administration code (freno.ts); none = its own
  origen?: (entity: number) => string | null;          // the key of the address a connection counts under (server.ts, origen.ts); none = all share one
  nacida?: (entity: number) => string | null;          // A05-M4: the guest id made for this connection, null when it came with its own token
  firmar?: (texto: string) => string;                  // the server's HMAC (secret.ts): ties an owner to THIS code without keeping it
  cerrar?: (entity: number, motivo: string) => void;   // close that connection (the server); none = only told
  ahora?: () => number;                                // the clock (ms) for silences and taking out; default Date.now
  log?: (line: string) => void;
  privado?: boolean;                                   // MOTOR_PRIVADO (privado.ts): only its community enters, whatever the stored «members only» says; the chat cannot lift it
  pase?: ConfigPase | null;                             // H3b: numinia.com's key, this world's id (+ org): a pass is checked at join; none = passes are ignored
  puerta?: Pick<Puerta, "agente" | "anadir" | "quitar" | "esHabitante" | "agentes">; // ADR-080: outside agents; none = /agente says there is no door
  personas?: () => Personas;                             // a person's data, to hand over and to erase (personas.ts); none = the orders say this server cannot
  habitante?: (id: string) => { escalon: number; modelo?: string; apariencia?: { modelo: string; escala?: number }; objeto?: string } | undefined; // t_5096d6f4: what the inhabitant's file says about the brain behind an «ia-<id>» (none / unknown id = nothing: the eyes read «desconocido»). Server-side only: the `ia` feature turns it into a size class
};
export type Veto = { nombre: string; motivo: string; por: string; cuando: string };
/** ux2-gente: a report — who reported (id, name), about whom (id, name), why, when (ISO). Kept in the store «denuncias». */
export type Denuncia = { de: string; deNombre: string; a: string; aNombre: string; motivo: string; cuando: string };
/** What the order `/agente` and numinia.com's panel (GET/POST/DELETE /agentes, agentes-http.ts) both do: ONE code path. */
export type AgenteDato = { id: string; nombre: string; clave: string; rol?: string };
export type AgenteVista = { id: string; nombre: string; rol: string | null; permisos: string[]; presente: boolean; organizacion?: true; estado?: EstadoIA };
/** `motivo` tells the HTTP door which status to use; `texto` is Spanish and is what the person reads in both doors. */
export type ResultadoAgente = { ok: true; texto: string; agente?: AgenteVista } | { ok: false; texto: string; motivo: "invalido" | "conflicto" | "no-hay" | "servidor" };
export type GestionAgentes = {
  listar(): AgenteVista[];
  anadir(responsable: string, d: AgenteDato): ResultadoAgente;
  quitar(id: string): ResultadoAgente;
};
const esIA = (id: string): boolean => id.startsWith("ia-"); // AIs (identidad.ts agenteDe): never members, never owners
/** What an AI may ever do here, whatever its role says (numinia-archive ADR-080: «nunca moderan»). */
export const PERMISOS_IA: ReadonlySet<Permiso> = new Set<Permiso>(["enter-worlds", "build-in-worlds"]);

export function crearRoles(o: OpcionesRoles) {
  const ahora = o.ahora ?? Date.now, log = o.log ?? (() => {}), enSuIdioma = vozDe(o.idioma ?? "es");
  const emisor = o.pase?.emisor ?? EMISOR_DEFECTO; // what people read about their pass names it
  const TEXTO_PRIVADO = textoPrivado(emisor);
  const esAdmin = comprobadorAdmin(o.admin);
  // C3: an owner is tied to the code it used. Kept: a fingerprint of the code — HMAC with the server's secret, so a
  // world zip (roles.json travels in it) never lets anyone test codes offline. A new code (the fleet's «change the
  // code») = those owners are no longer owners at the next start.
  const huella = esAdmin ? (o.firmar?.(`dueño\n${o.admin}`) || createHash("sha256").update(`dueño\n${o.admin}`).digest("hex").slice(0, 24)) : null;
  let roles: Rol[] = plantilla(o.construir);
  const miembros = new Map<string, string[]>();        // guest id -> role ids (besides @todos)
  const duenos = new Set<string>();
  const vetos = new Map<string, Veto>();
  const echados = new Map<string, { nombre: string; hasta: number }>();
  const silencios = new Map<string, number>();         // guest id -> until (ms); stored («silencios»), so a restart does not lift a silence
  const bloqueos = new Map<string, Set<string>>();     // F1: listener id -> ids they blocked; stored («b:<id>»), so a reload keeps it
  const freno = o.freno ?? crearFrenoAdmin(); // wrong codes per origin address: it outlives the connection
  const herencia = crearHerencia();                     // A05-M4: new identities from a sanctioned address; memory only
  /** Until when (ms) this id is silenced, by its own name or inherited; 0 = it speaks. */
  const calladoHasta = (id: string): number => { const t = ahora(), s = silencios.get(id) ?? silencios.get(marcaDe(id)) ?? 0; return Math.max(s > t ? s : 0, herencia.hasta(id, "silencio", t)); };
  /** Does `oyente` block `hablante`? Also when the one blocked erased their data and only the mark is left. */
  const bloquea = (oyente: string, hablante: string): boolean => { const b = bloqueos.get(oyente); return !!b && (b.has(hablante) || b.has(marcaDe(hablante))); };
  const borrando = new Map<string, { pide: string | null; en: boolean; desde?: number }>(); // whose data are being erased -> who asked; stored («borrar:<id>») until it is all on disk
  const nombres = new Map<string, string>();            // H3c: /nombre — guest id -> chosen name; stored («n:<id>»), never « · IA»
  const apariciones = new Map<string, { x: number; y: number; z: number }>(); // H3c: /aparecer — guest id -> their own spawn point; stored («ap:<id>»)
  let soloMiembros = false;
  let voz = o.voz ?? true;                             // without the feature running (bare servers) the seed is the answer
  const escenario = new Set<string>();                 // M17: person ids on stage (their voice reaches everyone). Memory only: an event is live, not a setting
  let iaAjeno = false;                                 // A06-M8: may AIs change what they did not place (the owner's /ia-ajeno)
  let iaSinConfirmar = false;                          // D-186: may AIs do what cannot be undone without a person's yes (the owner's /ia-sin-confirmar)
  let editorDirige = false;                            // config.editorDirige, only from the world's own file (datos/roles.jsonl): a PERSON who may build here also directs; off unless it says true
  let config: Record<string, unknown> = {};            // the world's settings as stored (fields this engine does not know are kept)
  let api: ServerApi | null = null;
  let gestion: GestionAgentes | null = null;           // set when the feature starts: the one code path for /agente and the HTTP door
  const porCerrar: { e: number; motivo: string }[] = [];
  const ajustes: AjustesRoles = { // the orders (roles-ordenes.ts) read and write these very variables
    get roles() { return roles; }, set roles(v) { roles = v; },
    get soloMiembros() { return soloMiembros; }, set soloMiembros(v) { soloMiembros = v; },
    get voz() { return voz; }, set voz(v) { voz = v; },
    get iaAjeno() { return iaAjeno; }, set iaAjeno(v) { iaAjeno = v; },
    get config() { return config; }, set config(v) { config = v; },
    get iaSinConfirmar() { return iaSinConfirmar; }, set iaSinConfirmar(v) { iaSinConfirmar = v; },
  };
  const { pases, pasesIA, cuentaPases, credencial, renovar, publicarIA, contarRechazo, salir, caducar } =
    crearPases({ o, ahora, log, emisor, porCerrar, api: () => api, accesoDe: (id) => accesoDe(id) });

  const miembroDe = (id: string | undefined): Miembro | null =>
    !id || esIA(id) ? null : duenos.has(id) ? { roles: miembros.get(id) ?? [], dueno: true } : miembros.has(id) ? { roles: miembros.get(id)! } : null;
  const concedidos = new Set<string>();                               // features/baculo: person ids that hold a staff now (the loan of `dirigir`)
  const accesoDe = (id: string | undefined): Acceso => {
    const ia = id && esIA(id) ? pasesIA.get(id.slice(3)) : undefined;
    if (ia) { // the pass already says what it may do (role ∩ responsible, trimmed); asleep never builds, whatever the pass lists
      const permisos = new Set(ia.permisos.filter((p) => PERMISOS_IA.has(p) && !(ia.state === "dormida" && p === "build-in-worlds")));
      return { permisos, altura: ia.altura < Number.MAX_VALUE ? ia.altura : BASE, dueno: false };
    }
    if (id && esIA(id)) { // an outside agent: its role in its file (an inhabitant: @todos), only what an AI may do
      const rol = o.puerta?.agente(id.slice(3))?.rol;
      const base = acceso(roles, rol ? { roles: [rol] } : null);
      return { permisos: new Set([...base.permisos].filter((p) => PERMISOS_IA.has(p))), altura: BASE, dueno: false };
    }
    const p = id && !duenos.has(id) ? pases.get(id) : undefined;
    const propio = p ? p.acceso : acceso(roles, miembroDe(id));
    // features/baculo: whoever holds a staff may direct for as long as they hold it (a loan of `manage-rituals`, nothing else:
    // the same height, so they reach no further over anyone; never an AI, never kept: the staff's feature says when it ends)
    // editorDirige: the same loan for as long as they may build (an AI never gets here)
    return id && (concedidos.has(id) || (editorDirige && tiene(propio, "construir"))) && !propio.permisos.has("manage-rituals") ? { ...propio, permisos: new Set([...propio.permisos, "manage-rituals" as const]) } : propio;
  };

  /** Why this person may not be in the world now (banned, taken out a while ago, members only), or null. The entrance and the uploads both ask it. */
  const motivoFuera = (id: string): string | null => {
    if (borrando.has(id)) return "Se están borrando tus datos de este mundo: espera un momento. / Your data in this world is being erased: wait a moment.";
    const v = vetos.get(id) ?? vetos.get(marcaDe(id)), ech = echados.get(id), t = ahora();
    if (v) return `Estás vetado en este mundo: ${v.motivo}`;
    if (ech && t < ech.hasta) return `Te sacaron de este mundo hace poco. Puedes volver dentro de ${Math.ceil((ech.hasta - t) / 60000)} min.`;
    if (ech) echados.delete(id);
    const heredado = herencia.hasta(id, "fuera", t); // says nothing about who or why: this may be somebody else behind the same address
    if (heredado) { const min = Math.ceil((heredado - t) / 60000); return `Moderación ha sacado a alguien de tu misma red: quien llega sin identidad espera ${min} min o pide permiso a moderación. / Someone on your network was removed: new visitors wait ${min} min or ask a moderator.`; }
    // members only: a role with enter-worlds lets you in — here, or on your pass
    const m = miembroDe(id), conPase = pases.has(id) && !duenos.has(id);
    // members only, or a private world (MOTOR_PRIVADO): the same gate, always on, and the visitor is told where to come in from
    return (o.privado || soloMiembros) && !esIA(id) && !((m || conPase) && tiene(accesoDe(id), "entrar")) ? (o.privado ? TEXTO_PRIVADO : "Este mundo es solo para sus miembros ahora mismo.") : null;
  };
  const todosConstruyen = (): boolean => roles.some((r) => esBase(r) && r.permisos.includes("build-in-worlds"));

  /** The question every permission check asks (api.puede, uploads, objetos). A visitor or an AI = @todos. */
  const puede = (who: Who | null, accion: string): boolean => accion === "construir-ajeno" // A06-M8: whoever builds; an AI only with the owner's yes
    ? tiene(accesoDe(who?.id), "construir") && (iaAjeno || !who || !esIA(who.id))
    : accion in ACCION_PERMISO && tiene(accesoDe(who?.id), accion as Accion);

  const part: ServerPart = serverPart(rolesFeature, (a) => {
    api = a;
    // what was kept (a world zip may bring roles numinia.com gave) is the truth: checked; a broken list falls back to the
    // template. Only a world with no roles yet takes --construir (MOTOR_CONSTRUIR) as its seed.
    const guardados = a.store.get("roles");
    let guardadosValen = false;
    if (guardados !== undefined) {
      const r = validarRoles(guardados);
      if (r.ok) { roles = r.value; guardadosValen = true; } else log(`[roles] los roles guardados no valen (${r.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}): uso los de STD-052`);
    }
    if (!guardadosValen) {
      a.store.set("roles", roles);
      log(`[roles] mundo sin roles guardados: empieza con la plantilla y @todos ${o.construir ? "construye" : "no construye"} (MOTOR_CONSTRUIR, solo esta vez; luego /construir todos|nadie)`);
    } else if (todosConstruyen() !== o.construir) {
      log(`[roles] este mundo guarda que @todos ${todosConstruyen() ? "construye" : "no construye"}: MOTOR_CONSTRUIR solo vale para un mundo nuevo (cámbialo con /construir todos|nadie)`);
    }
    const guardados2 = (a.store.get("duenos") as unknown[] | undefined) ?? [];
    let otros = 0;
    for (const d of guardados2) {
      const x = d as { id?: unknown; codigo?: unknown };
      if (huella && typeof x?.id === "string" && x.codigo === huella) duenos.add(x.id); else otros++;
    }
    if (otros) { a.store.set("duenos", [...duenos].map((id) => ({ id, codigo: huella }))); log(`[roles] ${otros} dueño(s) lo eran con otro código de administración (o sin él): ya no lo son; /dueño <código> con el de ahora`); }
    const c = a.store.get("config");
    config = c && typeof c === "object" && !Array.isArray(c) ? { ...(c as Record<string, unknown>) } : {};
    soloMiembros = config.soloMiembros === true;
    iaAjeno = config.iaAjeno === true;
    iaSinConfirmar = config.iaSinConfirmar === true;
    editorDirige = config.editorDirige === true;
    if (editorDirige) log("[roles] editorDirige: en este mundo quien puede construir también dirige y ve los resultados de todos (datos/roles.jsonl)");
    if (typeof config.voz === "boolean") voz = config.voz;
    else { config.voz = voz; a.store.set("config", config); log(`[roles] mundo sin ajuste de voz guardado: voz ${voz ? "sí" : "no"} (MOTOR_VOZ, solo esta vez; luego /voz sí|no)`); }
    for (const k of a.store.keys()) {
      if (k.startsWith("m:")) { const v = a.store.get(k); if (Array.isArray(v)) miembros.set(k.slice(2), v.filter((x) => roles.some((r) => r.id === x))); }
      if (k.startsWith("borrar:")) borrando.set(k.slice(7), { pide: null, en: false }); // a cut in the middle of an erase: finished now
      if (k.startsWith("veto:")) vetos.set(k.slice(5), a.store.get(k) as Veto);
      if (k.startsWith("b:")) { const v = a.store.get(k); if (Array.isArray(v)) bloqueos.set(k.slice(2), new Set(v.filter((x): x is string => typeof x === "string").slice(0, BLOQUEOS_MAX))); }
      if (k.startsWith("n:")) { const v = a.store.get(k); if (typeof v === "string" && v && !v.endsWith(MARCA_IA)) nombres.set(k.slice(2), v); }
      if (k.startsWith("ap:")) {
        const v = a.store.get(k) as { x?: unknown; y?: unknown; z?: unknown } | undefined;
        if (v && typeof v.x === "number" && typeof v.y === "number" && typeof v.z === "number") apariciones.set(k.slice(3), { x: v.x, y: v.y, z: v.z });
      }
    }
    const denGuardadas = a.store.get("denuncias");
    const denuncias: Denuncia[] = Array.isArray(denGuardadas) ? (denGuardadas as Denuncia[]).filter((d) => typeof d?.a === "string" && typeof d.motivo === "string").slice(-DENUNCIAS_MAX) : [];
    const ultimaDenuncia = new Map<string, number>(); // id -> ms of their last report (one a minute)
    const silGuardados = a.store.get("silencios");
    if (Array.isArray(silGuardados)) for (const s of silGuardados as { id?: unknown; hasta?: unknown }[]) if (typeof s?.id === "string" && typeof s.hasta === "number" && s.hasta > ahora()) silencios.set(s.id, s.hasta);
    log(`[roles] ${roles.map((r) => r.nombre).join(", ")} · ${duenos.size} dueños, ${miembros.size} con rol, ${vetos.size} vetados${o.privado ? " · privado (MOTOR_PRIVADO)" : soloMiembros ? " · solo para miembros" : ""} · @todos ${todosConstruyen() ? "construye" : "no construye"}${voz ? "" : " · sin voz"}`);

    const avisar = (e: number, texto: string) => a.emit("aviso", { quien: e, texto: cortar(enSuIdioma(texto), AVISO_MAX) }, "server");
    const cambio = (e: number) => a.emit("cambio", { quien: e }, "server");
    const nombre = (e: number) => a.who(e)?.nombre ?? `Robot ${e}`;
    const conectadoComo = (id: string) => a.players().filter((e) => a.who(e)?.id === id);
    const origenDe = (e: number): string | null => o.origen?.(e) ?? null;
    const guardarSilencios = () => a.store.set("silencios", [...silencios].filter(([, h]) => h > ahora()).map(([id, hasta]) => ({ id, hasta })));
    /** <persona> at the start of `resto`: the longest name of someone connected that it begins with. `aMiTambien` lets the
     * order name its author (the stage: you may put yourself on it). */
    const persona = (from: number, resto: string, aMiTambien = false): { e: number; id: string; nombre: string; resto: string } | null => {
      const k = resto.toLowerCase();
      let mejor: { e: number; id: string; nombre: string; resto: string } | null = null;
      for (const e of a.players()) {
        const w = a.who(e);
        if (!w) continue;
        const n = w.nombre.toLowerCase();
        if ((k === n || k.startsWith(n + " ")) && (!mejor || n.length > mejor.nombre.length)) mejor = { e, id: w.id, nombre: w.nombre, resto: resto.slice(n.length).trim() };
      }
      if (!mejor) avisar(from, resto ? `No veo a nadie conectado que se llame así. Escribe su nombre como lo ves sobre su cabeza.` : "¿A quién? Escribe su nombre como lo ves sobre su cabeza.");
      else if (mejor.e === from && !aMiTambien) { avisar(from, "Eso no te lo puedes hacer a ti."); return null; }
      return mejor;
    };
    /** The actor may do `accion` on `p` (permission + strictly below). Says why not. */
    const sobre = (from: number, accion: Accion, p: { id: string }): Acceso | null => {
      const yo = accesoDe(a.who(from)?.id);
      if (!tiene(yo, accion)) { avisar(from, `No tienes permiso para ${ACCION_TEXTO[accion]}.`); return null; }
      if (!porDebajo(yo, accesoDe(p.id))) { avisar(from, "Esa persona está a tu altura o por encima (o es dueña del mundo)."); return null; }
      return yo;
    };
    const sacar = (e: number, motivo: string) => { avisar(e, motivo); porCerrar.push({ e, motivo }); };
    const { entregar, pideDatos, otraPersona, pedirBorrado } = montarDatosPersona({
      a, o, ahora, log, huella, duenos, miembros, vetos, silencios, bloqueos, nombres, apariciones, ultimaDenuncia, escenario, concedidos, borrando, denuncias,
      esIA, accesoDe, persona, sobre, avisar, conectadoComo, sacar, guardarSilencios,
    });
    // ADR-080: managing the outside agents. The chat order and the HTTP door (agentes-http.ts) both call these two.
    const vistaAgente = (x: { id: string; nombre: string; rol?: string }): AgenteVista =>
      ({ id: x.id, nombre: x.nombre, rol: x.rol ?? null, permisos: [...accesoDe(`ia-${x.id}`).permisos].sort(), presente: conectadoComo(`ia-${x.id}`).length > 0 });
    gestion = {
      listar: () => {
        const fuera = (o.puerta?.agentes ?? []).map(vistaAgente), org = new Map<string, AgenteVista>();
        for (const e of a.players()) { // connected organization AIs (their pass is their registration)
          const id = a.who(e)?.id, pase = id && esIA(id) ? pasesIA.get(id.slice(3)) : undefined;
          if (pase && !org.has(pase.sub)) org.set(pase.sub, { id: pase.sub, nombre: pase.nombre ?? "IA", rol: pase.roles[0]?.nombre ?? null, permisos: [...accesoDe(id).permisos].sort(), presente: true, organizacion: true, estado: pase.state });
        }
        return [...fuera, ...org.values()];
      },
      anadir: (responsable, d) => {
        const pu = o.puerta;
        if (!pu) return { ok: false, motivo: "servidor", texto: "Este servidor no tiene puerta para agentes de fuera." };
        const id = d.id.toLowerCase(), rolTexto = (d.rol ?? "").trim();
        const rol = rolTexto ? rolPorNombre(roles, rolTexto) : null;
        if (rolTexto && !rol) return { ok: false, motivo: "invalido", texto: `¿Qué rol? Los de este mundo: ${roles.map((r) => r.nombre).join(", ")}.` };
        if (pu.esHabitante(id)) return { ok: false, motivo: "conflicto", texto: `«${id}» es un habitante de este mundo: a un agente de fuera dale otro id.` };
        const no = pu.anadir({ formato: AGENTE, id, nombre: d.nombre, responsable, clave: d.clave, ...(rol && !esBase(rol) ? { rol: rol.id } : {}), presencia: "a-demanda" });
        if (no) return { ok: false, motivo: no.startsWith("Ya hay un agente") ? "conflicto" : /^(No he podido|El fichero se guardó|Este mundo no tiene carpeta)/.test(no) ? "servidor" : "invalido", texto: `No lo añado: ${no}` };
        log(`[roles] ${responsable} añade el agente de fuera «${id}»${rol && !esBase(rol) ? ` con el rol ${rol.id}` : ""}`);
        const ag = pu.agente(id);
        return { ok: true, agente: ag ? vistaAgente(ag) : undefined, texto: `Hecho: «${d.nombre}${MARCA_IA}» puede entrar con su clave (aventura/agentes/${id}.json; responde ${responsable}). Hace lo de ${rol && !esBase(rol) ? `«${rol.nombre}»` : "@todos"}, pero una IA solo entra y construye: nunca modera.` };
      },
      quitar: (idTexto) => {
        const pu = o.puerta;
        if (!pu) return { ok: false, motivo: "servidor", texto: "Este servidor no tiene puerta para agentes de fuera." };
        const id = idTexto.toLowerCase();
        if (!id) return { ok: false, motivo: "invalido", texto: "Escribe /agente quitar <id>." };
        if (pu.esHabitante(id)) return { ok: false, motivo: "conflicto", texto: `«${id}» es un habitante (habitantes/${id}.json), no un agente de fuera: se quita en la aventura.` };
        const no = pu.quitar(id);
        if (no) return { ok: false, motivo: no.startsWith("No hay ningún agente") ? "no-hay" : "servidor", texto: no };
        for (const e of conectadoComo(`ia-${id}`)) sacar(e, "Este mundo ya no deja entrar a este agente: su clave se ha quitado.");
        log(`[roles] se quita el agente de fuera «${id}»`);
        return { ok: true, texto: `«${id}» ya no puede entrar en este mundo (si estaba dentro, ha salido).` };
      },
    };
    const confirmaciones = crearConfirmaciones({ api: a, avisar, enSuIdioma, relajado: () => iaSinConfirmar, ahora, log });
    const ordenes = crearOrdenes({
      confirmaciones,
      a, o, s: ajustes, ahora, log, huella, emisor, enSuIdioma, esAdmin, freno, herencia, duenos, miembros, vetos, echados, silencios, bloqueos, nombres, apariciones, ultimaDenuncia, escenario, denuncias, pases, bloqueosMax: BLOQUEOS_MAX, gestion, esIA, accesoDe, miembroDe, todosConstruyen, calladoHasta, persona, sobre, avisar, cambio, nombre, conectadoComo, origenDe, sacar, guardarSilencios, entregar, pideDatos, otraPersona, pedirBorrado,
    });

    // features/baculo tells us who holds a staff: the loan lasts exactly that long (an AI never gets it; a pass cannot give it)
    a.listen("baculo", "concesion", (m) => {
      const id = String(m.persona ?? "");
      if (!id || esIA(id)) return true;
      if (m.si === true) concedidos.add(id); else concedidos.delete(id);
      for (const e of conectadoComo(id)) cambio(e); // the director's page learns at once whether it may direct
      return true;
    });
    a.listen("chat", "orden", (m) => {
      const texto = String(m.texto ?? "").trim(), from = Number(m.quien);
      const i = texto.indexOf(" "), palabra = (i < 0 ? texto : texto.slice(0, i)).toLowerCase(), resto = i < 0 ? "" : texto.slice(i + 1).trim();
      const f = ordenes[palabra];
      if (!f) return false;
      f(from, resto);
      return true;
    });

    // who comes in: banned, taken out a while ago, or a visitor of a members-only world → told and closed
    a.onIdentify((e, w) => {
      contarRechazo(e, avisar); // a pass that was refused: say why first, then go on as a visitor
      const nacida = o.nacida?.(e); // with a pass the guest id behind it counts too: its token would open the door later
      if (nacida) herencia.nacer(nacida, origenDe(e), ahora());
      const fuera = motivoFuera(w.id);
      if (fuera) { sacar(e, fuera); return; }
      const t = ahora(), m = miembroDe(w.id), conPase = pases.has(w.id) && !duenos.has(w.id);
      const s = calladoHasta(w.id), propio = (silencios.get(w.id) ?? silencios.get(marcaDe(w.id)) ?? 0) > t;
      if (s) { a.emit("silencio", { quien: e, segundos: Math.ceil((s - t) / 1000) }, "server"); const min = Math.ceil((s - t) / 60000); avisar(e, propio ? `Sigues en silencio ${min} min más: nadie te lee en el chat ni te oye por voz.` : `Moderación ha silenciado a alguien de tu misma red: quien llega sin identidad queda en silencio ${min} min. / Someone on your network was muted: new visitors are muted for ${min} min.`); }
      // F1: the chat learns the blocks this device holds and the ones that hold it (entities are new on every connection)
      for (const otro of a.players()) {
        if (otro === e) continue;
        const ow = a.who(otro); if (!ow) continue;
        if (bloquea(w.id, ow.id)) a.emit("bloqueo", { quien: e, a: otro, si: 1 }, "server");
        if (bloquea(ow.id, w.id)) a.emit("bloqueo", { quien: otro, a: e, si: 1 }, "server");
      }
      if (m || conPase || (esIA(w.id) && pasesIA.has(w.id.slice(3)))) cambio(e);
      if (esIA(w.id)) publicarIA(a, e, w.id);
      // H3c: lo que se guarda con la identidad vuelve a aplicarse en cada conexión nueva de la misma persona.
      const nc = nombres.get(w.id);
      if (nc) a.emit("nombreCambiado", { quien: e, nombre: nc }, "server");
      const ap = apariciones.get(w.id);
      if (ap) a.teletransportar(e, ap);
    });
    a.onLeave((e) => { confirmaciones.fuera(e); salir(e); });
    // close on the next tick, after the answer has gone out
    a.onTick(() => {
      caducar(sacar);
      while (porCerrar.length) { const c = porCerrar.shift()!; if (o.cerrar) o.cerrar(c.e, c.motivo); }
    });
  });

  return {
    part, puede, credencial, renovar, motivoFuera,
    /** A05-M4: somebody this world or numinia.com vouches for (owner, a role, a pass): not a free identity, so no quota by address. */
    avalada: (id: string): boolean => duenos.has(id) || !!miembros.get(id)?.length || pases.has(id),
    /** For tests and the server: what someone with this id may do. */
    acceso: (id: string | undefined) => accesoDe(id),
    /** For /status: how many passes arrived, were accepted or refused, and why the last refusal (the verifier's short reason). */
    pases: () => ({ ...cuentaPases }),
    /** For /status (STD: personas vs agentes): `id` is an "ia-…" one. Its organization (ADR-080, a signed pass) when
     * it is one of numinia.com's agents; null for a world inhabitant (habitantes/<id>.json, P4) — those have no pass. */
    organizacionDeAgente: (id: string): string | null => (esIA(id) ? pasesIA.get(id.slice(3))?.org ?? null : null),
    /** ia-visible S1: the `ia` block of the latest pass of this AI (`id` is an "ia-…" one), or null: no block, a person, an outside agent.
     * Kept as the pass is (a fresh pass in mid-session replaces it); read by publicarIA (S2 body, S3 public card); the bubble (S8) and the call (S10) will read it too. */
    iaDe: (id: string): IABloque | null => (esIA(id) ? pasesIA.get(id.slice(3))?.ia ?? null : null),
    get roles(): readonly Rol[] { return roles; },
    get soloMiembros() { return soloMiembros || o.privado === true; },
    get privado() { return o.privado === true; },
    /** Are microphones relayed in this world (the stored setting; MOTOR_VOZ only seeded it)? The instance asks it. */
    get voz() { return voz; },
    /** F1: may `a` hear `de`? No while `de` is silenced by the world's roles, or while `a` has blocked `de`. The instance asks it per voice frame and listener. */
    oye(de: Who | null, a: Who | null): boolean {
      if (de && calladoHasta(de.id)) return false;
      return !(de && a && bloquea(a.id, de.id));
    },
    /** F1: for tests and /status: whom this id has blocked. */
    bloqueados: (id: string): readonly string[] => [...(bloqueos.get(id) ?? [])],
    /** ux2-gente: the reports this world keeps (for tests and /denuncias), oldest first. */
    denuncias: (): readonly Denuncia[] => (api ? ((api.store.get("denuncias") as Denuncia[] | undefined) ?? []) : []),
    /** M17: is this person on stage (/escenario)? The instance asks it per voice frame; a stage voice reaches everyone. */
    enEscenario: (id: string | undefined): boolean => id !== undefined && escenario.has(id),
    get todosConstruyen() { return todosConstruyen(); },
    get conectado() { return api !== null; },
    /** Outside agents (ADR-080): list/add/remove, the code behind `/agente` and the HTTP door. null until the feature has started. */
    get agentes(): GestionAgentes | null { return gestion; },
  };
}
