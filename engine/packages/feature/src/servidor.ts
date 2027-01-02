// ServerRuntime: runs the server parts inside the instance (intents, events, shared state, stores, routes, hooks).
import { TICK_HZ } from "../../core/src/index.ts";
import { clip, defineSchema, validate } from "../../schema/src/index.ts";
import { MSG } from "../../net/src/index.ts";
import type { Fields } from "../../net/src/index.ts";
import { descartar } from "./descartes.ts";
import { arranque } from "./arranque.ts";
import { claveConNombres, claveSuya, dentroDeValores, parteDe } from "./personas.ts";
import type { DatosPersona, Personas } from "./personas.ts";
import { alAlcanceEnAltura, HOW, INTERACT_SLACK_M, tarjetaOculta } from "./declaracion.ts";
import type { Feature } from "./declaracion.ts";
import {
  DEFAULT_RATE, FORGET_FACTOR, NEAR_RADIUS_M, QUEUE_PER_PLAYER, RAYO_MAX_M, RAYO_RATE, RESERVED_PATHS, STATE_KEY_BYTES,
  STATE_RADIUS_M, STATE_REFRESH_TICKS, STORE_KEYS_MAX, STORE_VALUE_MAX,
} from "./topes.ts";
import { buildCatalog, decodeFeatureMessage, encodeCatalog, encodeFeatureMessage, encodeState, featureIndex } from "./catalogo.ts";
import type { Catalog, Entry } from "./catalogo.ts";
import type {
  Atadura, HttpReply, HttpRequest, Msg, Paso, RayHit, Scope, ServerApi, ServerHost, ServerPart, StorageOp, Textos, Vuelta,
} from "./servidor-api.ts";
import { LISTEN_DEPTH } from "./servidor-api.ts";
import { NearIndex } from "./cercania.ts";
import { adoptarClaves } from "./fusionar.ts";

const mismosBytes = (a: Uint8Array | undefined, b: Uint8Array): boolean => a?.length === b.length && a.every((x, i) => x === b[i]);
/** E6: the fields the simulation's solid boxes are made of (U10's `solidsFrom`: `solido: true` and the world box). */
const CAJA = ["bx0", "by0", "bz0", "bx1", "by1", "bz1"] as const;
/** E6: what of a state value the solid boxes see: null when it is not `solido: true`, else its box numbers as one
 * string. `solidsFrom` reads nothing else (besides the key, which a set or delete never changes), so two values with
 * the same `cajaSolida` give the same boxes. Kept per entry when it is set, so a piece that edits the object it got
 * from `state.get` in place and sets it again still counts as a change. */
export function cajaSolida(v: Msg | undefined): string | null {
  if (v?.solido !== true) return null;
  let s = "";
  for (const k of CAJA) s += `${String(v[k])}\u0000`;
  if (v.trepable === true) s += "T"; // sim 11: the climbable flag is part of what the simulation reads
  return s;
}

type Route = { method: string; parts: string[]; feature: string; fn: (req: HttpRequest) => HttpReply };
type Entry2 = { value: Msg; at?: { x: number; z: number }; bytes?: Uint8Array; caja?: string | null; textos?: Textos; en?: Map<string, Uint8Array> }; // bytes: the STATE message, encoded once (H1: a zone's list goes to everyone who enters) · caja: its `cajaSolida` (E6) · en: the same message per language, for whoever chose one (`textos`)

/** B2: what one feature's hook cost in the LAST tick (ms, wall clock) and how often it threw since start. The instance's
 * server reads these right after each tick (server/metrics.ts CosteTick); nothing here keeps history. */
export type CosteGancho = { pieza: string; gancho: "intent" | "tick" | "vuelta" | "cerca"; ms: number; errores: number };

export class ServerRuntime {
  readonly catalog: Catalog;
  /** B2: one slot per feature and hook kind that runs inside tick(), in registration order (see CosteGancho). */
  readonly costes: CosteGancho[] = [];
  private readonly costeDe = new Map<string, CosteGancho>();
  private coste(pieza: string, gancho: CosteGancho["gancho"]): CosteGancho {
    const k = `${pieza}\u0000${gancho}`;
    let c = this.costeDe.get(k);
    if (!c) { c = { pieza, gancho, ms: 0, errores: 0 }; this.costeDe.set(k, c); this.costes.push(c); }
    return c;
  }
  readonly active: boolean;
  readonly stats = { received: 0, dropped: 0, bad: 0, events: 0, errors: 0 };
  private readonly host: ServerHost;
  private readonly entries: Entry[];
  private readonly catalogBytes: Uint8Array;
  private readonly handlers = new Map<number, { feature: string; fn: (from: number, msg: Msg) => void; coste: CosteGancho }>();
  private readonly hooks: { join: [string, (e: number) => void][]; leave: [string, (e: number) => void][]; tick: [string, (t: number) => void, CosteGancho][]; identify: [string, (e: number, w: { id: string; nombre: string }) => void][]; vuelta: [string, (v: Vuelta) => void, CosteGancho][]; zona: [string, (e: number, zona: string, tipo: "entra" | "sale") => void][]; adoptar: Map<string, (invitado: string, sub: string) => void> } = { join: [], leave: [], tick: [], identify: [], vuelta: [], zona: [], adoptar: new Map() };
  private readonly declaradas = new Map<string, Personas>();   // store.personas, by feature
  private readonly personas = new Map<string, DatosPersona>(); // api.onPersona, by feature
  private readonly almacenes = new Map<string, ServerApi["store"]>(); // identidad/i1: every feature's store, for adoptar
  private readonly zonas = new Map<string, { x: number; y: number; z: number; radio: number }>(); // M6 h13
  private readonly zonaDentro = new Map<string, Set<number>>(); // M6 h13: who was inside each zone last tick
  private zonaSeq = 0;
  private readonly routeList: Route[] = [];
  private readonly shared = new Map<string, Map<string, Entry2>>();
  /** U10: grows on every shared-state change (the instance looks at the mesh's entries again when it moves, D2). */
  stateVersion = 0;
  /** E6: grows only on a shared-state change the solid boxes can see: a thing that is or was `solido: true` set with
   * another box (`cajaSolida`), turned solid or not, or deleted. A counter ticking, a door's text or a creature losing
   * coherencia leaves it alone, so the instance redoes `solidsFrom` only when this moves. */
  solidsVersion = 0;
  // sim 12: bumped when an entry of a feature that declares `afecta: "pads"` is set or removed: the simulation's pad table is rebuilt only then.
  padsVersion = 0;
  /** U10: every shared-state entry of every feature, as [key, value] (keys prefixed by the feature id). */
  *allState(): Generator<[string, Msg]> { for (const [f, t] of this.shared) for (const [k, e] of t) yield [`${f}:${k}`, e.value]; }
  private readonly near = new Map<string, { index: NearIndex; pos: number; fields: Fields; table: Map<string, Entry2>; coste: CosteGancho }>(); // J9
  private readonly idiomas = new Map<number, string>(); // the language each connection asked for (memory only)
  private readonly known = new Map<number, Map<string, Set<string>>>(); // J9: player -> feature -> things it has
  private queue: { from: number; entry: Entry; msg: Msg; visto?: true }[] = []; // visto: `retener` already let it go on
  private readonly retenes: { feature: string; fn: (e: number, verbo: string, msg: Msg, seguir: () => void, confirm: string | undefined) => string | null }[] = []; // D-186: see ServerApi.retener
  private readonly waiting = new Map<number, number>();
  private readonly buckets = new Map<number, Map<number, { tokens: number; tick: number }>>();
  private readonly rayoBuckets = new Map<number, { tokens: number; tick: number }>(); // M6 h12
  private readonly failed = new Set<string>();
  private pasos: ((quien: number, paso: Paso) => void) | null = null; // A07-M11
  private readonly inicios = new Map<string, (entity: number, key: string) => void>();
  private liveAllowed?: (e: number, key: string) => boolean;
  private liveRemoved?: (key: string) => void;
  canShareLive(e: number, key: string): boolean { return this.liveAllowed?.(e, key) === true; }
  primeraClave(entity: number, key: string): void {
    for (const [id, fn] of this.inicios) {
      try { fn(entity, key); } catch (err) { this.fail(id, "en onPrimeraClave", err); }
    }
  }
  private readonly listeners = new Map<string, { feature: string; fn: (msg: Msg) => boolean | void }[]>(); // J3: "feature.event" -> server-side listeners
  private depth = 0;
  private readonly limites: { feature: string; fn: (e: number, accion: string) => string | null; atar?: (e: number) => Atadura | null }[] = []; // A07-M11C: see ServerApi.limitar
  private pide = -1; // A07-M11C: whose intent is running (-1 = none)
  private negado: string | null = null; // A07-M11C: why a limit refused `pide` the last time it was asked in this intent

  constructor(parts: readonly ServerPart[], host: ServerHost) {
    this.host = host;
    const built = buildCatalog(parts.map((p) => p.feature), host.log);
    this.catalog = built.catalog; this.entries = built.entries;
    if (host.idioma === "en") this.catalog.idioma = "en"; // additive: a Spanish world's catalog stays byte for byte
    this.catalogBytes = encodeCatalog(this.catalog);
    for (const p of parts) {
      if (!built.used.includes(p.feature)) continue;
      try {
        p.setup(this.api(p.feature));
        const de = p.feature.store?.personas ?? false;
        if (dentroDeValores(de) && !this.personas.get(p.feature.id)?.olvidar) this.host.log(`[funciones] '${p.feature.id}': personas names people inside values (${(de as readonly string[]).join(", ")}) and nobody erases them: call api.onPersona({ olvidar }) in its setup (docs/extender/datos-de-una-persona.md)`);
      }
      catch (e) { this.fail(p.feature.id, "al arrancar", e); }
    }
    this.active = built.used.length > 0;
  }

  /** B2: errors per feature since start, every hook and setup included (the log only says the first one per hook). */
  readonly erroresDe = new Map<string, number>();
  private fail(feature: string, where: string, e: unknown): void {
    this.stats.errors++;
    descartar({ funcion: feature, ruta: "", motivo: `failed ${where}: ${String((e as Error)?.message ?? e)}` });
    this.erroresDe.set(feature, (this.erroresDe.get(feature) ?? 0) + 1);
    const key = `${feature}:${where}`;
    if (!this.failed.has(key)) { this.failed.add(key); this.host.log(`[funciones] '${feature}' falló ${where}: ${String((e as Error)?.message ?? e)} (el resto sigue)`); }
  }
  private entry(feature: string, kind: "intent" | "event", name: string): Entry | undefined {
    return this.entries.find((e) => e.feature === feature && e.kind === kind && e.name === name);
  }
  private recipients(scope: Scope): number[] {
    if (scope === "server") return [];
    if (typeof scope === "object" && "only" in scope) return scope.only.filter((e) => !!this.host.position(e)); // J3b: a list chosen by the feature (chat's crowd cap)
    if (typeof scope === "object" && "to" in scope) return this.host.position(scope.to) ? [scope.to] : []; // in the world = connected; no list scan (J3 sends names one by one)
    const all = this.host.players();
    if (scope === "all") return all.slice();
    const except = scope.except?.length ? scope.except : null;
    if ("all" in scope) return except ? all.filter((e) => !except.includes(e)) : all.slice();
    const c = typeof scope.near === "number" ? this.host.position(scope.near) : scope.near;
    if (!c) return [];
    const r2 = (scope.radius ?? NEAR_RADIUS_M) ** 2;
    return all.filter((e) => { if (except?.includes(e)) return false; const p = this.host.position(e); return !!p && (p.x - c.x) ** 2 + (p.z - c.z) ** 2 <= r2; });
  }

  /** M6 h12: api.rayo, rate-limited per player (a token bucket like an intent's, but shared across every feature:
   * one player asking through two functions still spends from the same budget). Over budget: null, like a miss. */
  private rayo(entity: number, dir: { x: number; y: number; z: number }, max = RAYO_MAX_M): RayHit | null {
    const now = this.host.tick();
    let b = this.rayoBuckets.get(entity);
    if (!b) this.rayoBuckets.set(entity, (b = { tokens: RAYO_RATE.burst, tick: now }));
    b.tokens = Math.min(RAYO_RATE.burst, b.tokens + ((now - b.tick) * RAYO_RATE.perSecond) / TICK_HZ); b.tick = now;
    if (b.tokens < 1) return null;
    b.tokens -= 1;
    try { return this.host.rayo?.(entity, dir, max) ?? null; } catch (e) { this.fail("rayo", "en api.rayo", e); return null; }
  }

  /** M6 h13: every connected player within `radio` metres (3D) of a point. `capas` is accepted and ignored today
   * (reserved for M20: only the "jugador" layer exists until the object catalog lands). */
  private overlapSphere(x: number, y: number, z: number, radio: number): number[] {
    const r2 = radio * radio, out: number[] = [];
    for (const e of this.host.players()) {
      const p = this.host.position(e);
      if (p && (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 <= r2) out.push(e);
    }
    return out;
  }

  /** M6 h13: every registered zone against every connected player; who newly is/isn't inside fires onZona.
   * O(zonas × players) per tick — fine for the tens of zones a quest/scene needs; M20 can index this further. */
  private tickZonas(): void {
    if (!this.zonas.size) return;
    for (const [zid, f] of this.zonas) {
      const prev = this.zonaDentro.get(zid)!, now = new Set(this.overlapSphere(f.x, f.y, f.z, f.radio));
      for (const e of now) if (!prev.has(e)) for (const [id, fn] of this.hooks.zona) { try { fn(e, zid, "entra"); } catch (err) { this.fail(id, "en onZona", err); } }
      for (const e of prev) if (!now.has(e)) for (const [id, fn] of this.hooks.zona) { try { fn(e, zid, "sale"); } catch (err) { this.fail(id, "en onZona", err); } }
      this.zonaDentro.set(zid, now);
    }
  }

  /** What the host says, without the limits. */
  private propio(e: number, accion: string): boolean { try { return this.host.puede?.(e, accion) ?? false; } catch { return false; } }

  /** A07-M11C: the one answer every feature gets: the host's yes AND no limit against it. A07-M11D: the host asks it too, for what it decides
   * itself about a connected player (uploads, flying, stopping a screen). It calls `host.puede`, so `host.puede` must never call it. */
  puede(e: number, accion: string): boolean {
    if (!this.propio(e, accion)) return false;
    let porQue: string | null = null;
    for (const l of this.limites) {
      try { porQue = l.fn(e, accion); } catch (err) { this.fail(l.feature, "en limitar", err); return false; }
      if (porQue !== null) break;
    }
    if (e === this.pide) this.negado = porQue;
    return porQue === null;
  }

  /** A07-M11E: see ServerApi.atadura. A limiter that throws refuses, now or later. */
  private atadura(e: number): Atadura | null {
    const no: Atadura = () => "no se pudo comprobar el permiso", atados: Atadura[] = [];
    for (const l of this.limites) {
      const seguro = <T>(fn: () => T, si: T): T => { try { return fn(); } catch (err) { this.fail(l.feature, "en atadura", err); return si; } };
      const a = l.atar ? seguro(() => l.atar!(e), no) : null;
      if (a) atados.push((accion) => seguro(() => a(accion), no(accion)));
    }
    return atados.length ? (accion) => { for (const a of atados) { const porQue = a(accion); if (porQue !== null) return porQue; } return null; } : null;
  }

  /** A07-M11C: a refusal sent to whoever a limit just stopped says the limit's reason (when it fits), not «you have no permission». */
  private conMotivo(fields: Fields, msg: Msg, scope: Scope): Msg {
    const campo = fields.motivo;
    if (this.negado === null || !msg.motivo || campo?.kind !== "text" || typeof scope !== "object" || !("to" in scope) || scope.to !== this.pide) return msg;
    return new TextEncoder().encode(this.negado).length <= campo.maxBytes ? { ...msg, motivo: this.negado } : msg;
  }

  private api(f: Feature): ServerApi {
    const id = f.id, log = (l: string) => this.host.log(`[${id}] ${l}`);
    const pos = this.catalog.features.findIndex((c) => c.id === id);
    const stateSchema = f.state ? defineSchema(`${id}.state`, f.version, f.state.fields) : null;
    const table = new Map<string, Entry2>();
    this.shared.set(id, table);
    const index = f.state ? new NearIndex(f.state.radius ?? STATE_RADIUS_M) : null;
    if (index && f.state) this.near.set(id, { index, pos, fields: f.state.fields, table, coste: this.coste(id, "cerca") });
    // S4: bring back what was saved. State values are checked against today's schema: a value that no longer
    // fits (the feature changed shape) is dropped and counted, never sent to anyone.
    const persist = !!f.state?.persist, keeps = persist || !!f.store, storage = this.host.storage;
    const saved = keeps && storage ? storage.load(id) : null;
    if (keeps && !storage) log("sin carpeta de datos: lo que guarda esta función se pierde al reiniciar (DATOS_DIR)");
    const box = new Map<string, unknown>(f.store && saved ? saved.store : []);
    if (saved && persist && stateSchema) {
      let dropped = 0;
      for (const [k, s] of saved.state) {
        // A tolerant feature reads over-limit numbers clipped; the saved value is only rewritten if the entry is changed later.
        const c = f.state!.tolerant ? clip(stateSchema, s.value) : null, v = c ? c.result : validate(stateSchema, s.value);
        const name = String((s.value as Msg | null)?.nombre ?? ""), who = `'${k}'${name ? ` «${name}»` : ""}`;
        if (c && v.ok) for (const x of c.clipped) log(`${who}: ${x.field} = ${x.from} pasa el tope; se usa ${x.to}`);
        if (c && !v.ok) log(`${who} no se entiende (${v.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}): no se enseña, el dato se conserva`);
        if (v.ok) { table.set(k, s.at ? { value: v.value, at: s.at, caja: cajaSolida(v.value) } : { value: v.value, caja: cajaSolida(v.value) }); if (s.at) index?.put(k, s.at); } else dropped++;
      }
      if (dropped && !f.state!.tolerant) log(`${dropped} claves guardadas ya no cumplen el esquema (versión ${saved.version} → ${f.version}): no se cargan`);
    }
    if (saved) log(`recupero lo guardado: ${table.size} claves de estado, ${box.size} del almacén`);
    const save = (op: StorageOp) => storage?.record(id, f.version, op);
    const keyOk = (key: string, what: string) => { if (key.length === 0 || new TextEncoder().encode(key).length > STATE_KEY_BYTES) { log(`${what}: la clave debe tener 1-${STATE_KEY_BYTES} bytes`); return false; } return true; };
    const api: ServerApi = {
      id,
      on: (intent, fn) => {
        const e = this.entry(id, "intent", intent);
        if (!e) { log(`on('${intent}'): no está declarado en intents (hay: ${Object.keys(f.intents ?? {}).join(", ") || "ninguno"})`); return; }
        this.handlers.set(e.index, { feature: id, fn, coste: this.coste(id, "intent") });
      },
      emit: (event, msg, scope) => {
        const e = this.entry(id, "event", event);
        if (!e) { log(`emit('${event}'): no está declarado en events`); return 0; }
        const v = validate(e.schema, this.conMotivo(e.fields, msg, scope));
        if (!v.ok) { log(`emit('${event}') no cumple su esquema: ${v.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`); return 0; }
        const to = this.recipients(scope);
        if (to.length) { const bytes = encodeFeatureMessage(e.index, e.fields, v.value); for (const p of to) this.host.send(p, bytes); }
        this.stats.events++;
        return to.length + (typeof scope === "object" && "only" in scope && scope.silent === true ? 0 : this.tell(`${id}.${event}`, v.value));
      },
      state: {
        get: (key) => table.get(key)?.value,
        keys: () => [...table.keys()],
        set: (key, value, opts) => {
          if (!stateSchema || !f.state) { log("state.set: la función no declara state"); return false; }
          if (opts?.at && !f.state.card) { log(`state.set('${key}', …, { at }): algo que se pone en el mundo necesita su ficha: declara state.card (rol, nombre…) ${HOW}`); return false; }
          if (key.length === 0 || new TextEncoder().encode(key).length > STATE_KEY_BYTES) { log(`state.set: la clave debe tener 1-${STATE_KEY_BYTES} bytes`); return false; }
          const v = validate(stateSchema, value);
          if (!v.ok) { descartar({ funcion: id, ruta: key, motivo: `does not match the schema: ${v.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}` }); log(`state.set('${key}') no cumple su esquema: ${v.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`); return false; }
          const before = table.get(key);
          const bytes = encodeState(pos, key, f.state.fields, v.value);
          const caja = cajaSolida(v.value);
          const entrada: Entry2 = { value: v.value, at: opts?.at, bytes, caja, textos: opts?.textos };
          table.set(key, entrada); this.stateVersion++;
          if (id === "objetos" && before?.value.tipo === "video" && v.value.tipo !== "video") this.liveRemoved?.(key);
          if ((before?.caja ?? null) !== caja) this.solidsVersion++; // E6: the boxes changed
          if (f.afecta === "pads") this.padsVersion++; // sim 12
          if (f.afecta === "solidos" && !mismosBytes(before?.bytes, bytes)) this.solidsVersion++; // sim 11: a switch changed what the simulation honours
          if (persist) save(opts?.at ? { op: "s", key, value: v.value, at: opts.at } : { op: "s", key, value: v.value });
          if (opts?.at && index) { // J9: only who is near
            if (before && !before.at) for (const pl of this.host.players()) this.knows(pl, id).add(key); // it was global: everyone had it, the far ones must forget it
            index.put(key, opts.at); this.pushThing(id, key); return true;
          }
          if (before?.at) { index?.remove(key); for (const m of this.known.values()) m.get(id)?.delete(key); }
          for (const p of this.host.players()) this.host.send(p, this.bytesPara(p, pos, key, f.state.fields, entrada));
          return true;
        },
        delete: (key) => {
          const before = table.get(key);
          if (!table.delete(key)) return;
          if (id === "objetos" && before?.value.tipo === "video") this.liveRemoved?.(key);
          this.stateVersion++;
          if (f.afecta === "pads") this.padsVersion++; // sim 12
          if (before?.caja != null || f.afecta === "solidos") this.solidsVersion++; // E6: a solid went away (sim 11: or a switch)
          if (persist) save({ op: "sd", key });
          const bytes = encodeState(pos, key, null);
          if (before?.at) { // J9: only those who had it
            index?.remove(key);
            for (const [p, m] of this.known) if (m.get(id)?.delete(key)) this.host.send(p, bytes);
            return;
          }
          for (const p of this.host.players()) this.host.send(p, bytes);
        },
      },
      store: {
        get: (key) => box.get(key),
        keys: () => [...box.keys()],
        set: (key, value) => {
          if (!f.store) { log("store.set: declara store: { describe } en la función para guardar datos"); return false; }
          if (!keyOk(key, "store.set")) return false;
          let json: string | undefined;
          try { json = JSON.stringify(value); } catch { json = undefined; }
          if (json === undefined || new TextEncoder().encode(json).length > STORE_VALUE_MAX) { log(`store.set('${key}'): el valor debe ser JSON de como mucho ${STORE_VALUE_MAX} bytes`); return false; }
          if (!box.has(key) && box.size >= STORE_KEYS_MAX) { log(`store.set('${key}'): el almacén ya tiene ${STORE_KEYS_MAX} claves; borra alguna`); return false; }
          const clean = JSON.parse(json);
          box.set(key, clean); save({ op: "k", key, value: clean });
          return true;
        },
        delete: (key) => { if (box.delete(key)) save({ op: "kd", key }); },
        purge: () => { storage?.purgar?.(id); },
      },
      route: (method, path, fn) => {
        const clean = "/" + path.split("/").filter(Boolean).join("/");
        if (RESERVED_PATHS.includes(clean) || clean === "/a" || clean.startsWith("/a/")) { log(`route: ${clean} es del motor (/a/ son los ficheros por su sha256)`); return; }
        const parts = clean.split("/").slice(1);
        if (this.routeList.some((r) => r.method === method && r.parts.join("/") === parts.join("/"))) { log(`route: ${method} ${clean} ya existe`); return; }
        this.routeList.push({ method, parts, feature: id, fn });
      },
      onJoin: (fn) => { this.hooks.join.push([id, fn]); },
      onIdentify: (fn) => { this.hooks.identify.push([id, fn]); },
      onAdoptar: (fn) => { this.hooks.adoptar.set(id, fn); },
      onPersona: (datos) => { this.personas.set(id, datos); },
      who: (e) => this.host.who?.(e) ?? null,
      liveScreen: id === "ficha-mundo" && this.host.liveScreen ? {
        ...this.host.liveScreen,
        bind: (allowed, removed) => { this.liveAllowed = allowed; this.liveRemoved = removed; },
      } : undefined,
      ...arranque,
      estadoDe: (feature) => ({ keys: () => [...(this.shared.get(feature)?.keys() ?? [])], get: (key) => this.shared.get(feature)?.get(key)?.value }),
      onLeave: (fn) => { this.hooks.leave.push([id, fn]); },
      onTick: (fn) => { this.hooks.tick.push([id, fn, this.coste(id, "tick")]); },
      onVuelta: (fn) => { this.hooks.vuelta.push([id, fn, this.coste(id, "vuelta")]); },
      volverASeguro: (e) => { try { return this.host.volverASeguro?.(e) ?? false; } catch (x) { log(`volverASeguro: ${String((x as Error)?.message ?? x)}`); return false; } },
      players: () => this.host.players().slice(), // E6: a piece still gets its own array (the host's may be a shared, frozen view)
      position: (e) => this.host.position(e),
      tick: () => this.host.tick(),
      sign: (text) => this.host.sign?.(text) ?? "",
      recibo: (d) => { try { return this.host.recibo?.(d) ?? ""; } catch (e) { log(`recibo: ${String((e as Error)?.message ?? e)}`); return ""; } },
      verificarRecibo: (token) => { try { return this.host.verificarRecibo?.(token) ?? { ok: false, motivo: "este mundo no comprueba recibos" }; } catch { return { ok: false, motivo: "no se pudo comprobar" }; } },
      emisor: () => this.host.emisor?.() ?? "",
      teletransportar: (e, cerca, o) => { try { return this.host.teletransportar?.(e, cerca, o) ?? null; } catch (x) { log(`teletransportar: ${String((x as Error)?.message ?? x)}`); return null; } },
      rayo: (e, dir, max) => this.rayo(e, dir, max),
      admitePlataformas: (pasos) => this.host.admitePlataformas?.(pasos.map(([key, box]) => [`${id}:${key}`, box] as const)) ?? pasos.map(() => false),
      puedeVolar: (e) => { try { return this.host.puedeVolar?.(e) ?? false; } catch { return false; } },
      concederVuelo: (e, concede) => { try { this.host.concederVuelo?.(e, concede); } catch (x) { log(`concederVuelo: ${String((x as Error)?.message ?? x)}`); } },
      ordenar: (e, orden, rechazo) => { try { return this.host.ordenar?.(e, orden, rechazo) ?? false; } catch (x) { log(`ordenar: ${String((x as Error)?.message ?? x)}`); return false; } },
      leyendoNormas: (e) => { try { return this.host.leyendoNormas?.(e) ?? false; } catch { return false; } },
      hecho: (tipo, datos) => { try { this.host.hecho?.(tipo, datos); } catch { /* the book never breaks a feature */ } },
      sentado: (e) => { try { return this.host.sentado?.(e) ?? false; } catch { return false; } },
      enSuelo: (e) => { try { return this.host.enSuelo?.(e) ?? true; } catch { return true; } },
      mando: (e) => { try { return this.host.mando?.(e) ?? null; } catch { return null; } },
      impulsos: () => { try { return this.host.impulsos?.() ?? []; } catch { return []; } },
      trepas: () => { try { return this.host.trepas?.() ?? []; } catch { return []; } },
      lanzamientos: () => { try { return this.host.lanzamientos?.() ?? []; } catch { return []; } },
      trepar: (e, on) => { try { return this.host.trepar?.(e, on) ?? false; } catch { return false; } },
      vozBurbujas: (v) => { try { this.host.vozBurbujas?.(v); } catch (x) { log(`vozBurbujas: ${String((x as Error)?.message ?? x)}`); } },
      vozSubtitulos: (e, leen) => { try { this.host.vozSubtitulos?.(e, leen); } catch (x) { log(`vozSubtitulos: ${String((x as Error)?.message ?? x)}`); } },
      vozLectores: (e) => { try { return this.host.vozLectores?.(e) ?? 0; } catch { return 0; } },
      vozIA: (f) => { try { this.host.vozIA?.(f); } catch (x) { log(`vozIA: ${String((x as Error)?.message ?? x)}`); } },
      overlapSphere: (x, y, z, radio) => this.overlapSphere(x, y, z, radio),
      zona: (forma) => { const zid = `z${++this.zonaSeq}`; this.zonas.set(zid, { ...forma }); this.zonaDentro.set(zid, new Set()); return zid; },
      zonaQuitar: (zid) => { this.zonas.delete(zid); this.zonaDentro.delete(zid); },
      onZona: (fn) => { this.hooks.zona.push([id, fn]); },
      puede: (e, accion) => this.puede(e, accion),
      limitar: (fn, atar) => { this.limites.push({ feature: id, fn, atar }); return (e, accion) => this.propio(e, accion); },
      atadura: (e) => this.atadura(e),
      retener: (fn) => { this.retenes.push({ feature: id, fn }); },
      confirmarRecepcion: (e, id) => this.host.confirmarRecepcion?.(e,id),
      onPrimeraClave: (fn) => { this.inicios.set(id, fn); },
      activo: (sha256, ext = "glb") => { try { return /^[0-9a-f]{64}$/.test(sha256) && (this.host.activo?.(sha256, ext) ?? false); } catch { return false; } },
      avatarPropio: (sha256, ext = "vrm") => { try { return /^[0-9a-f]{64}$/.test(sha256) ? this.host.avatarPropio?.(sha256, ext) ?? null : null; } catch (x) { log(`avatarPropio: ${String((x as Error)?.message ?? x)}`); return "no se pudo comprobar la licencia de ese avatar"; } },
      medidas: (sha256, ext) => { try { return /^[0-9a-f]{64}$/.test(sha256) ? this.host.medidas?.(sha256, ext) ?? null : null; } catch { return null; } },
      trazoPuntos: (sha256) => { try { return /^[0-9a-f]{64}$/.test(sha256) ? this.host.trazoPuntos?.(sha256) ?? null : null; } catch { return null; } },
      apuntarPaso: (e, paso) => this.pasos?.(e, paso),
      onPaso: (fn) => { this.pasos = fn; },
      tamano: (sha256, ext) => { try { return /^[0-9a-f]{64}$/.test(sha256) ? this.host.tamano?.(sha256, ext) ?? null : null; } catch { return null; } },
      listen: (feature, event, fn) => {
        if (!this.entries.some((x) => x.feature === feature && x.kind === "event" && x.name === event)) log(`listen('${feature}', '${event}'): este servidor no tiene ese evento (¿falta la función '${feature}'?); no oirás nada`);
        const k = `${feature}.${event}`;
        this.listeners.set(k, [...(this.listeners.get(k) ?? []), { feature: id, fn }]);
      },
      visible: (e) => this.host.visible?.(e) ?? [],
      idiomaMundo: this.host.idioma,
      idiomaDe: (e) => this.idiomas.get(e) ?? null,
      ponerIdioma: (e, idioma) => this.ponerIdioma(e, idioma),
      aventura: (carpeta, idioma) => {
        if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(carpeta)) { log(`aventura('${carpeta}'): una carpeta en minúsculas, sin barras`); return []; }
        try { return this.host.aventura?.(carpeta, idioma) ?? []; } catch (e) { log(`aventura('${carpeta}'): ${String((e as Error)?.message ?? e)}`); return []; }
      },
      within: (e, key) => {
        const s = table.get(key), me = this.host.position(e), c = f.state?.card, it = c?.interact;
        if (!s || !me || !it || tarjetaOculta(c, s.value)) return false;
        // a thing everybody knows (set without `at`) has its place in the card's own fields
        const at = s.at ?? (c.at ? { x: Number(s.value[c.at[0]]), z: Number(s.value[c.at[1]]) } : null);
        if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.z)) return false;
        const r = (typeof it.radius === "number" ? it.radius : Number(s.value[it.radius])) + INTERACT_SLACK_M;
        return (at.x - me.x) ** 2 + (at.z - me.z) ** 2 <= r * r && alAlcanceEnAltura(me.y, s.value.y);
      },
      log,
    };
    if (f.store) { this.almacenes.set(id, api.store); this.declaradas.set(id, f.store.personas); }
    return api;
  }

  /** J3: run the server-side listeners of one feature's event (in the order they listened). Returns how many said
   * they handled it. A listener that throws is logged once; chains deeper than LISTEN_DEPTH are cut. */
  private tell(key: string, msg: Msg): number {
    const ls = this.listeners.get(key);
    if (!ls) return 0;
    if (this.depth >= LISTEN_DEPTH) { this.host.log(`[funciones] '${key}': más de ${LISTEN_DEPTH} eventos encadenados; corto aquí`); return 0; }
    const copy = Object.freeze({ ...msg });
    let handled = 0;
    this.depth++;
    try { for (const l of ls) { try { if (l.fn(copy) === true) handled++; } catch (e) { this.fail(l.feature, `en listen('${key}')`, e); } } }
    finally { this.depth--; }
    return handled;
  }

  /** Someone joined: send what the server runs and the current shared state, then tell the features. */
  /** Which feature a message of ours belongs to (FEATURE: its intent/event; STATE: its table), or null for anything else / unknown.
   * The instance uses it to keep a «visita de enlace» (net/enlace.ts) to the features it may talk to. */
  funcionDe(bytes: Uint8Array): string | null {
    if (bytes[0] === MSG.FEATURE) return this.entries[featureIndex(bytes)]?.feature ?? null;
    if (bytes[0] === MSG.STATE) return this.catalog.features[featureIndex(bytes)]?.id ?? null;
    return null;
  }

  /** `solo`: a visit that may talk to those features only (net/enlace.ts): the others' join hooks do not run for it. */
  join(entity: number, solo?: readonly string[]): void {
    if (!this.active) return;
    this.host.send(entity, this.catalogBytes);
    const me = this.host.position(entity);
    this.catalog.features.forEach((cf, pos) => {
      const table = this.shared.get(cf.id);
      if (!table || !cf.state) return;
      for (const [key, s] of table) if (!s.at) this.host.send(entity, this.bytesPara(entity, pos, key, cf.state.fields, s)); // global state: everyone (encoded once)
      const n = this.near.get(cf.id);
      if (n && me) { // J9: things in the world, only the near ones
        const r2 = n.index.radius ** 2, mine = this.knows(entity, cf.id);
        for (const key of n.index.around(me.x, me.z)) {
          const s = table.get(key);
          if (s?.at && (s.at.x - me.x) ** 2 + (s.at.z - me.z) ** 2 <= r2) { this.host.send(entity, this.bytesPara(entity, pos, key, cf.state.fields, s)); mine.add(key); }
        }
      }
    });
    for (const [id, fn] of this.hooks.join) { if (solo && !solo.includes(id)) continue; try { fn(entity); } catch (e) { this.fail(id, "en onJoin", e); } }
  }

  /** I1: the instance bound a guest identity to this entity. */
  identify(entity: number, solo?: readonly string[]): void {
    const w = this.host.who?.(entity);
    if (!this.active || !w) return;
    for (const [id, fn] of this.hooks.identify) { if (solo && !solo.includes(id)) continue; try { fn(entity, w); } catch (e) { this.fail(id, "en onIdentify", e); } }
  }

  /** identidad/i1: the first numinia.com pass of someone who was a guest here: what every feature's store kept under the
   * guest id now hangs from the pass's `sub` (the generic move, or the feature's own onAdoptar). Done once: afterwards
   * nothing is under the guest id, so the same pass again moves nothing. Returns how many keys the generic move touched. */
  adoptar(invitado: string, sub: string): number {
    let n = 0;
    if (!this.active || !invitado || !sub || invitado === sub) return 0;
    for (const [id, store] of this.almacenes) {
      const propio = this.hooks.adoptar.get(id);
      try { if (propio) propio(invitado, sub); else n += adoptarClaves(store, invitado, sub); } catch (e) { this.fail(id, "en onAdoptar", e); }
    }
    if (n) this.host.log(`[identidad] ${invitado} pasa a ser ${sub}: ${n} claves movidas`);
    return n;
  }

  /** Everything the features' stores keep about one person, by feature. Read-only. */
  reunirPersona(id: string): Record<string, Record<string, unknown>> {
    const out: Record<string, Record<string, unknown>> = {};
    for (const [f, store] of this.almacenes) {
      const p = this.declaradas.get(f) ?? false, propio = this.personas.get(f)?.reunir;
      if (p === false) continue;
      const suyo: Record<string, unknown> = propio ? propio(id) : {};
      if (!propio) for (const k of store.keys()) {
        const v = claveSuya(p, k, id) ? store.get(k) : claveConNombres(p, k) ? parteDe(store.get(k), id) : undefined;
        if (v !== undefined) suyo[k] = v;
      }
      if (Object.keys(suyo).length) out[f] = suyo;
    }
    return out;
  }

  /** Erase one person from every store: the feature's own part first, then the keys that are theirs; every store that keeps
   * people is folded, so no older value stays in its journal. Throws nothing: returns the features whose part failed. */
  olvidarPersona(id: string): string[] {
    const fallan: string[] = [];
    for (const [f, store] of this.almacenes) {
      const p = this.declaradas.get(f) ?? false;
      if (p === false) continue;
      try { this.personas.get(f)?.olvidar?.(id); } catch (e) { fallan.push(f); this.fail(f, "en onPersona.olvidar", e); }
      for (const k of store.keys()) if (claveSuya(p, k, id)) store.delete(k);
      store.purge?.();
    }
    return fallan;
  }

  leave(entity: number, solo?: readonly string[]): void {
    // Like tickZonas, include link visits: the next player may reuse this id before the next tick.
    for (const [zid, inside] of this.zonaDentro) {
      if (!inside.delete(entity)) continue;
      for (const [id, fn] of this.hooks.zona) { try { fn(entity, zid, "sale"); } catch (err) { this.fail(id, "en onZona", err); } }
    }
    for (const [id, fn] of this.hooks.leave) { if (solo && !solo.includes(id)) continue; try { fn(entity); } catch (e) { this.fail(id, "en onLeave", e); } }
    // A link visit also releases its id: `solo` limits the hooks, not which pending intents must go.
    if (this.waiting.delete(entity)) this.queue = this.queue.filter((it) => it.from !== entity);
    this.buckets.delete(entity); this.known.delete(entity); this.idiomas.delete(entity); this.rayoBuckets.delete(entity);
  }

  /** A FEATURE message from a player. Returns false if it is malformed (the caller counts it). */
  receive(from: number, bytes: Uint8Array): boolean {
    const e = this.entries[featureIndex(bytes)];
    if (!e || e.kind !== "intent") { this.stats.bad++; return false; }
    const raw = decodeFeatureMessage(bytes, e.fields);
    const v = raw ? validate(e.schema, raw) : null;
    if (!v || !v.ok) { this.stats.bad++; return false; }
    this.stats.received++;
    // rate limit per player and intent: a bucket of `burst` tokens refilled at `perSecond`
    const rate = e.rate ?? DEFAULT_RATE, now = this.host.tick();
    let mine = this.buckets.get(from);
    if (!mine) this.buckets.set(from, (mine = new Map()));
    let b = mine.get(e.index);
    if (!b) mine.set(e.index, (b = { tokens: rate.burst, tick: now }));
    b.tokens = Math.min(rate.burst, b.tokens + ((now - b.tick) * rate.perSecond) / TICK_HZ); b.tick = now;
    const queued = this.waiting.get(from) ?? 0;
    if (b.tokens < 1 || queued >= QUEUE_PER_PLAYER) { this.stats.dropped++; return true; }
    b.tokens -= 1;
    this.waiting.set(from, queued + 1);
    this.queue.push({ from, entry: e, msg: v.value });
    return true;
  }

  /** D-186: does some piece hold this intent (ServerApi.retener)? Whoever asked is told why through the piece's own `rechazado`. */
  private retenida(it: { from: number; entry: Entry; msg: Msg }): boolean {
    let usado = false;
    const seguir = (): void => {
      if (usado || !this.host.position(it.from)) return;
      usado = true;
      this.waiting.set(it.from, (this.waiting.get(it.from) ?? 0) + 1); // so that leaving drops it, like any other intent
      this.queue.push({ from: it.from, entry: it.entry, msg: it.msg, visto: true });
    };
    for (const r of this.retenes) {
      let porQue: string | null;
      try { porQue = r.fn(it.from, `${it.entry.feature}.${it.entry.name}`, it.msg, seguir, it.entry.confirm); } catch (err) { this.fail(r.feature, "en retener", err); return true; }
      if (porQue === null) continue;
      const e = this.entry(it.entry.feature, "event", "rechazado"), v = e ? validate(e.schema, { motivo: porQue }) : null;
      if (e && v?.ok) this.host.send(it.from, encodeFeatureMessage(e.index, e.fields, v.value));
      else this.host.log(`[${r.feature}] retener: «${it.entry.feature}» no puede decir el motivo (${porQue})`);
      return true;
    }
    return false;
  }

  /** Called once per tick by the instance, after the simulation step: intents in arrival order, then tick hooks. */
  tick(): void {
    if (!this.active) return;
    for (const c of this.costes) c.ms = 0; // B2: each slot says what THIS tick cost (performance.now() around each hook)
    const q = this.queue; this.queue = []; this.waiting.clear();
    for (const it of q) {
      const h = this.handlers.get(it.entry.index);
      if (!h) continue;
      if (!it.visto && this.retenes.length && this.retenida(it)) continue;
      const a = performance.now();
      this.pide = it.from; this.negado = null;
      try { h.fn(it.from, it.msg); } catch (e) { h.coste.errores++; this.fail(h.feature, `en on('${it.entry.name}')`, e); }
      this.pide = -1; this.negado = null;
      h.coste.ms += performance.now() - a;
    }
    const t = this.host.tick();
    if (this.hooks.vuelta.length) for (const v of this.host.vueltas?.() ?? []) for (const [id, fn, c] of this.hooks.vuelta) { const a = performance.now(); try { fn(v); } catch (e) { c.errores++; this.fail(id, "en onVuelta", e); } c.ms += performance.now() - a; } // D-045
    this.tickZonas(); // M6 h13
    for (const [id, fn, c] of this.hooks.tick) { const a = performance.now(); try { fn(t); } catch (e) { c.errores++; this.fail(id, "en onTick", e); } c.ms += performance.now() - a; }
    this.refreshNear(t % STATE_REFRESH_TICKS); // a tenth of the players each tick: each one every 0.5 s, no spike
  }

  private knows(player: number, feature: string): Set<string> {
    let m = this.known.get(player);
    if (!m) this.known.set(player, (m = new Map()));
    let s = m.get(feature);
    if (!s) m.set(feature, (s = new Set()));
    return s;
  }

  /** The STATE message of an entry as this player reads it. Only the text fields of the schema may differ between languages: a place, a model or a
   * switch is one for everybody. Words that do not fit fall back to the entry's own (said in the log). */
  private bytesPara(player: number, pos: number, key: string, fields: Fields, s: Entry2): Uint8Array {
    const idioma = s.textos && this.idiomas.get(player);
    if (!idioma) return (s.bytes ??= encodeState(pos, key, fields, s.value));
    let b = s.en?.get(idioma);
    if (b) return b;
    const f = this.catalog.features[pos]!, value: Msg = { ...s.value };
    try {
      for (const [k, t] of Object.entries(s.textos!(idioma) ?? {})) if (fields[k]?.kind === "text" && typeof t === "string") value[k] = t;
      const v = validate(defineSchema(`${f.id}.state`, f.version, fields), value);
      if (v.ok) b = encodeState(pos, key, fields, v.value);
      else this.host.log(`[${f.id}] '${key}' in «${idioma}» does not fit (${v.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}): sent as written`);
    } catch (e) { this.fail(f.id, "en textos", e); }
    b ??= s.bytes ??= encodeState(pos, key, fields, s.value);
    (s.en ??= new Map()).set(idioma, b);
    return b;
  }
  /** See ServerApi.ponerIdioma. */
  private ponerIdioma(player: number, idioma: string): void {
    if (!this.host.position(player) || this.idiomas.get(player) === idioma) return;
    this.idiomas.set(player, idioma);
    this.catalog.features.forEach((cf, pos) => {
      for (const [key, s] of this.shared.get(cf.id) ?? []) {
        if (s.textos && cf.state && (!s.at || this.known.get(player)?.get(cf.id)?.has(key))) this.host.send(player, this.bytesPara(player, pos, key, cf.state.fields, s));
      }
    });
  }

  /** J9: a thing was set at a place: send it to who is near (or already had it, up to the forget distance); tell who moved out of reach to forget it. */
  private pushThing(feature: string, key: string): void {
    const n = this.near.get(feature)!, s = n.table.get(key)!, r2 = n.index.radius ** 2, f2 = (n.index.radius * FORGET_FACTOR) ** 2;
    for (const p of this.host.players()) {
      const me = this.host.position(p);
      if (!me || !s.at) continue;
      const d2 = (s.at.x - me.x) ** 2 + (s.at.z - me.z) ** 2, mine = this.knows(p, feature);
      if (d2 <= r2 || (mine.has(key) && d2 <= f2)) { this.host.send(p, this.bytesPara(p, n.pos, key, n.fields, s)); mine.add(key); }
      else if (mine.delete(key)) this.host.send(p, encodeState(n.pos, key, null));
    }
  }

  /** J9: people moved; each gets the things that came near and forgets the far ones. `slice` = only the players
   * whose position in the list is slice modulo STATE_REFRESH_TICKS (the instance passes tick % 10); none = all. */
  refreshNear(slice?: number): number {
    let sent = 0;
    for (const [id, n] of this.near) {
      if (n.index.size === 0) continue;
      const a = performance.now();
      const r2 = n.index.radius ** 2, f2 = (n.index.radius * FORGET_FACTOR) ** 2;
      const players = this.host.players();
      for (let i = 0; i < players.length; i++) {
        if (slice !== undefined && i % STATE_REFRESH_TICKS !== slice) continue;
        const p = players[i], me = this.host.position(p);
        if (!me) continue;
        const mine = this.knows(p, id);
        for (const key of mine) {
          const s = n.table.get(key);
          if (!s?.at) { mine.delete(key); continue; }
          if ((s.at.x - me.x) ** 2 + (s.at.z - me.z) ** 2 > f2) { mine.delete(key); this.host.send(p, encodeState(n.pos, key, null)); sent++; }
        }
        for (const key of n.index.around(me.x, me.z)) {
          if (mine.has(key)) continue;
          const s = n.table.get(key)!;
          if (s.at && (s.at.x - me.x) ** 2 + (s.at.z - me.z) ** 2 <= r2) { mine.add(key); this.host.send(p, this.bytesPara(p, n.pos, key, n.fields, s)); sent++; }
        }
      }
      n.coste.ms += performance.now() - a;
    }
    return sent;
  }

  /** HTTP for the features' routes; null when no route matches. */
  http(method: string, path: string, query: Record<string, string>, body: string): HttpReply | null {
    if (method !== "GET" && method !== "POST") return null;
    const parts = path.split("/").filter(Boolean);
    for (const r of this.routeList) {
      if (r.method !== method || r.parts.length !== parts.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < parts.length && ok; i++) {
        if (r.parts[i].startsWith(":")) { try { params[r.parts[i].slice(1)] = decodeURIComponent(parts[i]); } catch { ok = false; } }
        else ok = r.parts[i] === parts[i];
      }
      if (!ok) continue;
      try { return r.fn({ method, path, params, query, body }); }
      catch (e) { this.fail(r.feature, `en la ruta ${method} /${r.parts.join("/")}`, e); return { status: 500, type: "json", body: { error: `la función '${r.feature}' falló; el resto sigue` } }; }
    }
    return null;
  }

  routes(): string[] { return this.routeList.map((r) => `${r.method} /${r.parts.join("/")} (${r.feature})`); }
}
