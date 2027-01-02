// The server side of the plug as a contract: what the host lends, what a piece is given (ServerApi) and what a server part is.
import type { Feature } from "./declaracion.ts";
import type { DatosPersona } from "./personas.ts";

/** S4: what a feature had saved (state entries and store entries) and how changes are recorded. The server
 * gives a file-backed one (packages/server/src/datos.ts); without one, everything lives in memory only. */
export type Saved = { version: number; state: [string, { value: Msg; at?: { x: number; z: number } }][]; store: [string, unknown][] };
export type StorageOp = { op: "s"; key: string; value: Msg; at?: { x: number; z: number } } | { op: "sd"; key: string } | { op: "k"; key: string; value: unknown } | { op: "kd"; key: string };
export interface FeatureStorage {
  load(feature: string): Saved | null; record(feature: string, version: number, op: StorageOp): void;
  /** Optional: fold this feature's journal into a fresh snapshot at the next flush, so values that were replaced or deleted no longer sit in the files (a migration of a secret). */
  purgar?(feature: string): void;
}

/** The words of one shared entry in another language: only its text fields are read, everything else is the entry's. undefined = as it is.
 * Asked when somebody who reads that language is about to receive the entry. */
export type Textos = (idioma: string) => Msg | undefined;

export type ServerHost = {
  liveScreen?: {
    human(e: number): boolean;
    available(e: number, key: string): boolean;
    revoke(e: number, key: string): void;
  };
  /** The world's language (ficha.json): "en" marks the catalog so an AI door reads it in English. */
  idioma?: string;
  /** Connected entities, join order. Read-only: the instance hands out one shared (frozen) array, rebuilt only when
   * someone joins or leaves (E6), so the runtime's own walks copy nothing. */
  players(): readonly number[];
  position(entity: number): { x: number; y: number; z: number } | null; // metres (y = the feet's height); null if gone
  send(entity: number, bytes: Uint8Array): void;                // reliable, in order
  tick(): number;
  log(line: string): void;
  sign?(text: string): string;                                  // HMAC of `text` with the server's secret; "" when there is none
  storage?: FeatureStorage;                                     // S4: where persisted state and stores live (none = memory only)
  who?(entity: number): { id: string; nombre: string } | null;  // I1: the guest behind an entity (null for bots)
  puede?(entity: number, accion: string): boolean;              // H1: may this player do this ("construir"…)? none = no. H3 makes it roles
  /** Only the first declaration for a live share also credits its sender. */
  confirmarRecepcion?(e: number, id: number): { emisor?: number; key: string } | undefined;
  activo?(sha256: string, ext: string): boolean;                // H9: is there a file /a/<sha256>.<ext> on this server? none = no
  avatarPropio?(sha256: string, ext: string): string | null;    // AVL2: may this uploaded file be a person's OWN avatar? null = yes, else why not; none = null
  medidas?(sha256: string, ext: string): { ancho: number; alto: number } | null; // U12: a picture's size in pixels; none = null
  trazoPuntos?(sha256: string): number | null;                  // J18b: how many points the stroke file /a/<sha256>.trazo holds; none = null
  tamano?(sha256: string, ext: string): number | null;          // the size in bytes of the file /a/<sha256>.<ext> (the world's sounds are capped by it); none = null
  visible?(entity: number): readonly number[];                  // J3: who this player's page draws (its last snapshot); none = []
  aventura?(carpeta: string, idioma?: string): { fichero: string; texto: string }[]; // J5: the adventure's text files in one folder (AVENTURA_DIR); none = []
  recibo?(d: BienFirmable): string;                             // N10: a good's ownership receipt signed by the world (server/recibos.ts); none = ""
  verificarRecibo?(token: string): ReciboLeido;                 // N10: check any world's receipt (its key is inside); none = refused
  emisor?(): string;                                            // N10: the public key this world signs receipts with; none = ""
  teletransportar?(entity: number, cerca: { x: number; y: number; z: number }, o?: Teletransporte): { x: number; y: number; z: number } | null; // N16: the instance moves an avatar to a free spot; none = null
  volverASeguro?(entity: number): boolean;                      // D-045: the instance orders an avatar back to its last safe spot (next step, recorded); none = false
  vueltas?(): Vuelta[];                                         // D-045: the returns the instance made since the last call (drained); none = []
  /** M6 h12: a ray from this player's eyes (its position plus eye height) in direction `dir` (need not be unit length),
   * up to `max` metres, against the world's collision mesh (M6: no mesh set yet = always null). The runtime itself
   * rate-limits calls (RAYO_RATE): the host need not count them. */
  rayo?(entity: number, dir: { x: number; y: number; z: number }, max: number): RayHit | null;
  admitePlataformas?(pasos: readonly (readonly [string, Msg])[]): boolean[];
  /** H2 historia 5: make an avatar do something on purpose (api.ordenar); none = always false. */
  ordenar?(entity: number, orden: Orden, rechazo?: (motivo: string) => void): boolean;
  /** jetpack: grant (or take back) flight for one avatar whatever the world's `vuelo` says; none = no-op. */
  concederVuelo?(entity: number, concede: boolean): void;
  /** MOV1: may this avatar fly now (the world's `vuelo` or a grant)? none = false. */
  puedeVolar?(entity: number): boolean;
  /** condiciones/c5: is this avatar inside the bubble, reading the world's norms? (none = false) */
  leyendoNormas?(entity: number): boolean;
  /** MIS-248: write a fact into the world's book of events (evento@1; no person field exists). none = the book is off. */
  hecho?(tipo: string, datos?: Record<string, unknown>): void;
  /** asiento: is this avatar seated (the simulation's MODO_SENTADO, which a stick or a jump ends by itself)? (none = false) */
  sentado?(entity: number): boolean;
  /** impulso: is this avatar standing on its floor (not rising, not falling)? (none = true: nobody is known to be in the air) */
  enSuelo?(entity: number): boolean;
  /** misiones: the command the instance applied for this avatar in its last step (null = none arrived); none = null. */
  mando?(entity: number): Mando | null;
  /** impulso: the dashes the simulation made in its last step (sim 10: the dash is decided inside the step); none = []. */
  impulsos?(): readonly Impulso[];
  /** trepar: the climbing the simulation did in its last step (sim 11); none = []. */
  trepas?(): readonly Trepa[];
  /** trampolin: the jump-pad launches the simulation made in its last step (sim 12); none = []. */
  lanzamientos?(): readonly Lanzamiento[];
  /** trepar: hold the climb button for this avatar (an agent's `trepar` verb) until it is turned off; false when the world's switch is off or the avatar is gone. none = false. */
  trepar?(entity: number, on: boolean): boolean;
  /** burbujas: the voice relay asks this per frame (none = no bubbles: voice by nearness only). */
  vozBurbujas?(v: VozBurbujas | null): void;
  /** subtitulos: this person reads captions of the voices they hear (none = nobody does: the relay keeps no count). */
  vozSubtitulos?(entity: number, leen: boolean): void;
  /** subtitulos: how many people with captions on were sent this speaker's voice in the last two seconds (none = 0). */
  vozLectores?(entity: number): number;
  /** consola-ia: the relay of a voice clip for one AI asks this per piece: is `quien` inside the bubble of the AI `ia`? (none = no AI bubbles: no clip goes anywhere). */
  vozIA?(dentro: ((ia: number, quien: number) => boolean) | null): void;
};
/** burbujas: how the voice relay sees the bubbles of the world. `de(e)` = the bubble a person is in (an index ≥ 0) or -1, worked out once per tick (O(1) per frame);
 * `abierta(b)` = that bubble only widens (people near it outside also hear those inside) instead of isolating. */
export type VozBurbujas = { de(entity: number): number; abierta(burbuja: number): boolean };
/** M6 h12: where a ray stopped — metres, and the unit normal of the surface it hit, facing the ray. */
export type RayHit = { x: number; y: number; z: number; nx: number; ny: number; nz: number; distancia: number };
/** sim 10: a dash the simulation made: who, from where to where (metres; feet height). */
export type Impulso = { entity: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };
/** misiones: a person's command as the simulation applied it (x, z: the stick, -1 to 1). */
export type Mando = { x: number; z: number; corre: boolean; salta: boolean };
/** sim 11: climbing the simulation did: who, what (`sube` = going up or down a face, `corona` = mantled onto the top) and where (metres; feet height). */
export type Trepa = { entity: number; que: "sube" | "corona"; x: number; y: number; z: number };
/** sim 12: a jump-pad launch the simulation made: who, and which pad (its state key in the trampolin feature). */
export type Lanzamiento = { entity: number; pad: string };
/** D-045: a return the instance made: who, where to (metres) and why (caida = fell under the world's floor, pedido = asked). */
export type Vuelta = { entity: number; x: number; y: number; z: number; motivo: "caida" | "pedido" };
/** N16: how the instance looks for a free spot (rings in metres, 0 = the point; heading 0-7 from +z; most metres down). */
export type Teletransporte = { radios?: readonly number[]; rumbo?: number; caida?: number };
/** H2 historia 5: what `api.ordenar` can make an avatar do (D-041's cable turns a trigger into one of these). `poner` is
 * D-045's quadruple by another name; `cerca` is `teletransportar` (a free spot is found first); the other four are H2
 * historias 2-4's QUIETO/EMPUJAR/SENTAR/VOLAR. */
export type Orden =
  | { poner: { x: number; y: number; z: number } }
  | { cerca: { x: number; y: number; z: number }; radios?: readonly number[]; rumbo?: number; caida?: number }
  | { quieto: number } // seconds, > 0
  | { empujar: { vx: number; vy: number; vz: number } } // m/s
  | { sentar: { x: number; y: number; z: number; rumbo?: number } } // degrees
  | { volar: boolean }
  | { impulso: { dx: number; dz: number } }; // sim 10: the 6 m dash along (dx, dz) (any size, -127..127 like a stick); refused (nothing happens) in cooldown, in the air, frozen, or with no room
/** N10 (bienes digitales): what a feature asks the world to sign — the good (id = 24 hex, unique per world), its owner
 * (the guest id), the quest it came from and the instant (ISO 8601 UTC). The world adds v, tipo, mundo and emisor. */
export type BienFirmable = { id: string; objeto: { id: string; nombre: string; descripcion: string; modelo: string; licencia: string }; dueno: string; mision: string; instante: string };
/** A receipt read: valid (its payload, its sha256 and whether THIS world signed it) or why not. */
export type ReciboLeido = { ok: true; recibo: BienFirmable & { v: 1; tipo: "bien"; mundo: string; emisor: string }; huella: string; nuestro: boolean } | { ok: false; motivo: string };
/** Who gets an event: everyone, one player, the players near a player or a point, or (J3) "server": no page, only
 * the server-side listeners of other features (`api.listen`), e.g. a command typed in the chat. `only` (J3b): exactly
 * these players (those not connected are skipped), one encoded message for all of them; `silent: true` = the
 * server-side listeners do not hear it again (they already heard this line when it was first emitted). */
export type Scope = "all" | "server" | { to: number } | { only: readonly number[]; silent?: boolean } | { all: true; except: number[] } | { near: number | { x: number; z: number }; radius?: number; except?: number[] }; // F1 `except`: these players never get it (someone they blocked)
export const LISTEN_DEPTH = 4;            // J3: events that trigger events that trigger events… stop here
export type HttpRequest = { method: "GET" | "POST"; path: string; params: Record<string, string>; query: Record<string, string>; body: string };
/** `cache`: qué poner en `cache-control` (S6: una tabla que no cambia mientras el motor vive se puede guardar un
 *  rato). Sin decir nada, `no-store`: una respuesta de una función del motor suele depender de quién pregunta.
 *  `cors: true`: cualquier origen puede leerla (solo datos públicos, como los ficheros /a/), p. ej. la página de dev,
 *  que vive en otro puerto que su servidor. */
export type HttpReply = { status?: number; type?: "json" | "html" | "text"; cache?: string; cors?: boolean; body: unknown };
export type Msg = Record<string, unknown>;
/** One undoable change. `volver` checks permission and staleness itself and tells the person why not: "hecho" = reverted (the entry
 * moves to the other pile), "caducado" = somebody changed it since (dropped), "no" = not allowed now (kept). */
export type Paso = {
  volver(quien: number, rehacer: boolean): "hecho" | "caducado" | "no";
  /** Why the last `volver` did not return "hecho", for a caller that only hears the pile keeper (an AI). */
  porQue?: string;
  /** A07-M11B: may THIS person do it by hand? Asked before an AI acting for them takes it back, when building permission is not the rule. */
  puede?(quien: number): boolean;
};

/** A07-M11E: why something left for later may no longer do `accion` (null = it may). See `ServerApi.atadura`. */
export type Atadura = (accion: string) => string | null;

export type ServerApi = {
  /** Private to the world settings piece. Never a role or a replicated state entry. */
  liveScreen?: NonNullable<ServerHost["liveScreen"]> & {
    bind(allowed: (e: number, key: string) => boolean, removed: (key: string) => void): void;
  };
  readonly id: string;
  /** A player asked for something. Already validated against the declaration and rate-limited. */
  on(intent: string, fn: (from: number, msg: Msg) => void): void;
  /** Tell players something. Returns how many got it. */
  emit(event: string, msg: Msg, scope: Scope): number;
  /** Shared state by key, validated against the declared state, sent to everyone (and to whoever joins later). `at` is kept for area-of-interest scoping later (J9). */
  state: { get(key: string): Msg | undefined; set(key: string, value: Msg, opts?: { at?: { x: number; z: number }; textos?: Textos }): boolean; delete(key: string): void; keys(): string[] };
  /** S4: server-only data that survives restarts (declare `store` first). JSON values up to STORE_VALUE_MAX bytes, STORE_KEYS_MAX keys. Never sent to pages. */
  store: { get(key: string): unknown; set(key: string, value: unknown): boolean; delete(key: string): void; keys(): string[];
    /** Rewrite this feature's saved files from what the store holds now, dropping every older value of a key (the files keep a journal of changes, so a replaced or deleted secret would otherwise stay in it until it is folded). Use it once after migrating a secret; no-op without a data folder. */
    purge?(): void };
  /** An HTTP route on the instance's own port (e.g. the URL a QR opens). Paths like "/e/:token". */
  route(method: "GET" | "POST", path: string, fn: (req: HttpRequest) => HttpReply): void;
  onJoin(fn: (entity: number) => void): void;
  /** I1: the page showed who it is (a guest id that stays the same across visits). Key per-person data by `who.id`, never by entity. */
  onIdentify(fn: (entity: number, who: { id: string; nombre: string }) => void): void;
  /** identidad/i1: a guest's first numinia.com pass. Without this hook the engine moves every store key `…:<guest>` (and
   * `…:<guest>~n` pages) under `sub`, joining with `fusionar` when `sub` already had it. Declare it only when the owner
   * lives inside the values (bienes) or an in-memory cache must follow (inventario, misiones); then do the whole move. */
  onAdoptar(fn: (invitado: string, sub: string) => void): void;
  /** Somebody takes or erases what is theirs (`store.personas`). Declare it when their id is inside values, or a copy in memory
   * must go too: `olvidar` runs before the engine deletes the keys that are theirs. They are never connected at that moment. */
  onPersona(datos: DatosPersona): void;
  /** Read-only look at the shared state of ANOTHER feature on this server (its keys and values, as every page gets them).
   * For a piece that must know what the world holds before it decides (the cable's «Decirlo» lists the real objects).
   * Never writes; a feature this server does not have gives an empty view. */
  estadoDe(feature: string): { keys(): string[]; get(key: string): Msg | undefined };
  /** I1: the guest behind an entity, or null (bots, or before onIdentify). */
  who(entity: number): { id: string; nombre: string } | null;
  /** Send `rechazado { motivo }` (at most 160 bytes) to this player only. The piece declares that event. */
  rechazar(entity: number, motivo: string): void;
  /** The person's name as others read it (at most 40 bytes); «Persona <entity>» when there is none. */
  nombreDe(entity: number): string;
  /** The key to file per-person data under: `who.id`, or `e<entity>` before the page has said who it is. */
  clavePersona(entity: number): string;
  /** A chat order («/word …») whose first word, in lower case, is one of `palabras`. `partes` is the line split by spaces; return true when handled. */
  ordenDeChat(palabras: readonly string[], fn: (from: number, partes: string[], palabra: string) => boolean | void): void;
  onLeave(fn: (entity: number) => void): void;
  onTick(fn: (tick: number) => void): void;
  players(): readonly number[];
  /** Where a player stands, in metres: x, z and `y` (the feet's height; 0 on the flat ground). null if gone. */
  position(entity: number): { x: number; y: number; z: number } | null;
  tick(): number;
  log(line: string): void;
  /** 24 hex characters: HMAC-SHA256 of `text` with the server's secret (env MOTOR_SECRET, 16+ characters). "" when the server has no secret: refuse whatever needed it. Use it to sign URLs/tokens; features cannot import node:crypto. */
  sign(text: string): string;
  /** H1: may this player do this? Actions today: "construir" (place, move, delete things in the world). The server
   * decides with the world's roles (H3; @todos building or not is stored in the world: MOTOR_CONSTRUIR only seeds a
   * new one, then /construir). Ask it on every intent that changes the world; never trust the page. */
  puede(entity: number, accion: string): boolean;
  /** A07-M11C: narrow what `puede` answers, for EVERY feature at once (objetos: an AI building on someone's request). `fn` returns null, or the
   * reason it may not, in words for whoever asked; it only ever takes a permission away, and one that throws refuses. While an intent runs, that
   * reason replaces the piece's own in the refusal its sender gets (field `motivo`). Returns the question WITHOUT the limits, for the piece that sets them. */
  limitar(fn: (entity: number, accion: string) => string | null, atar?: (entity: number) => Atadura | null): (entity: number, accion: string) => boolean;
  /** A07-M11E: for work done LATER on behalf of whoever caused it (a cable's waiting step). null = nothing binds this player now (a person, an AI
   * acting on its own): nothing to ask. Otherwise keep the answer and call it when the time comes: null = go on, else why not. It speaks of what
   * bound them when you asked (`limitar`'s `atar`): that same request, never a later one nor somebody else's in the same seat. */
  atadura(entity: number): Atadura | null;
  /** D-186: hold an intent of ANY piece before it runs (`verbo` = «piece.intent»). `fn` returns null (it runs now) or why it waits, in words for whoever
   * asked: they get it as the piece's `rechazado`. Keep `seguir` and call it, once, to run that same message on the next tick; never called = never done.
   * `confirm`: what that intent declares it loses.
   * Every check of the piece runs then. One that throws holds the intent for good. */
  retener(fn: (entity: number, verbo: string, msg: Msg, seguir: () => void, confirm: string | undefined) => string | null): void;
  /** Server-side only: first complete key frame of a live share, not evidence of reception. */
  onPrimeraClave?(fn: (entity: number, key: string) => void): void;
  /** Only the first declaration for a live share also credits its sender. */
  confirmarRecepcion?(e: number, id: number): { emisor?: number; key: string } | undefined;
  /** H9: is there a file /a/<sha256>.<ext> on this server — the house library or something a builder uploaded?
   * (ext defaults to "glb"). Read-only; ask it before putting a model in the world. */
  activo(sha256: string, ext?: string): boolean;
  /** AVL2: may the file /a/<sha256>.<ext> be a person's OWN avatar? null = yes; otherwise the reason it is not (short text, to
   * announce to that person). The server answers with the file's own licence: a CC0 avatar passes; a CC BY one passes only if
   * the world lists it (entorno/avatares.json, with its credit). A host that does not answer allows (null). Ask it before storing
   * a person's pick of an uploaded avatar; a world's own listing and a house avatar never go through it. Read-only. */
  avatarPropio(sha256: string, ext?: string): string | null;
  /** U12: how many pixels a picture on this server measures (png, jpg, webp: read from the file's header, never from a
   * page), or null (not here, not a picture). A phone photo turned by its EXIF orientation is measured standing. */
  medidas(sha256: string, ext: string): { ancho: number; alto: number } | null;
  /** J18b: how many points the brush stroke /a/<sha256>.trazo holds (the file this server checked on upload), or null (not here, not a stroke).
   * The server prices a stroke with it (objetos: strokes per person, triangles per world). */
  trazoPuntos(sha256: string): number | null;
  /** The size in bytes of the file /a/<sha256>.<ext> this server holds, or null (not here, or no index). The world's sound table is capped with it. */
  tamano(sha256: string, ext: string): number | null;
  /** J3: hear an event of another feature (or your own) on the server, e.g. ("chat", "orden") for commands or
   * ("chat", "dicho") for near chat (an AI inhabitant, P5). Runs inside that emit; return true if you handled it.
   * Text inside is untrusted: never put it in an agent's instructions (STD-050). */
  listen(feature: string, event: string, fn: (msg: Msg) => boolean | void): void;
  /** A07-M11: a change its author can undo. It lands on that person's ONE undo pile (kept by whoever calls `onPaso`), in the order made. */
  apuntarPaso(quien: number, paso: Paso): void;
  onPaso(fn: (quien: number, paso: Paso) => void): void;
  /** J3: the entities this player's page draws now (its last snapshot: the area of interest, at most K). */
  visible(entity: number): readonly number[];
  /** J5: the text files an adventure ships in one of its folders (`<AVENTURA_DIR>/<carpeta>/`, sorted by name; the
   * server's own folder, never the page's). Read-only and unvalidated: check them against your format. [] without one. */
  aventura(carpeta: string, idioma?: string): { fichero: string; texto: string }[];
  /** The language of the adventure files returned without an override. */
  readonly idiomaMundo?: string;
  /** The language this connection asked to read the world in; null = it never said (it reads the world's own). */
  idiomaDe(entity: number): string | null;
  /** This connection reads the world in `idioma` from now on: the entries set with `textos` that it has are sent to it again. Nobody else hears
   * of it and nothing is stored: it ends with the connection. */
  ponerIdioma(entity: number, idioma: string): void;
  /** J4: is this player within reach of this thing of yours (its card's interact radius plus INTERACT_SLACK_M, and, when
   * the thing's state has a `y`, within ALCANCE_ALTURA_M of it in height)? Ask it on every intent a thing receives: the
   * page shows the prompt, the server decides. */
  within(entity: number, key: string): boolean;
  /** N10: the world's signed proof that a good belongs to `d.dueno` ("nb1.…", Ed25519, packages/server/src/recibos.ts),
   * or "" when the world has no secret (MOTOR_SECRET): then give no good. No chain, no wallet: a receipt anyone checks. */
  recibo(d: BienFirmable): string;
  /** N10: check a receipt from this world or any other (the signer's public key is inside; `nuestro` = signed here). */
  verificarRecibo(token: string): ReciboLeido;
  /** N10: the public key this world signs its receipts with («ed25519:<43>»), "" when it signs none. */
  emisor(): string;
  /** N16: put this player at the first free spot near `cerca` (metres): the INSTANCE moves the avatar (the only door into
   * the simulation a feature has: inside the world, on a floor at most `caida` m below, overlapping no solid). Returns where
   * it stands, or null (gone, no free spot, a server without it): nothing moved. Decide first whether they may go. */
  teletransportar(entity: number, cerca: { x: number; y: number; z: number }, o?: Teletransporte): { x: number; y: number; z: number } | null;
  /** D-045: put this player back on the last spot where they stood on a floor (or the world's `vuelta` point). The INSTANCE
   * does it at the next step with a recorded order (replayable). Returns false when nothing will move (gone, already on the
   * way, no safe spot known). The return itself arrives through `onVuelta` (the instance also returns people on its own
   * when they fall under the world's `sueloMinimo`). */
  volverASeguro(entity: number): boolean;
  /** D-045: the instance put someone back on a safe spot (after a fall, or because a feature asked): say it to the page. */
  onVuelta(fn: (v: Vuelta) => void): void;
  /** M6 h12: a ray from this player's eyes in direction `dir` (need not be unit length), up to `max` metres (default
   * RAYO_MAX_M), against the world's collision mesh — the house's eyes for a thing that reaches out: darts, fishing,
   * a teleport beam, construir's own picker. Rate-limited per player (RAYO_RATE: 4/s, burst 8); over budget returns
   * null, same as a miss. Returns null when nothing is hit, the player is gone, or the world has no mesh yet. */
  rayo(entity: number, dir: { x: number; y: number; z: number }, max?: number): RayHit | null;
  /** Check every platform step proposed for this tick, [key, box] each, together and against the authoritative bodies, before publishing any:
   * one answer per step, same order. When two cannot both happen the later one in the list waits. */
  admitePlataformas(pasos: readonly (readonly [string, Msg])[]): boolean[];
  /** H2 historia 5: make an avatar do something on purpose — frozen, pushed, seated, flying, put somewhere (`poner`)
   * or near somewhere (`cerca`, like `teletransportar`). The server decides (R-1): false when the avatar is gone, a
   * number is out of range (`empujar` over IMPULSO_MAX m/s on a component, a place outside the world; the reason goes
   * to `rechazo`) or (`volar: true`)
   * this avatar may not fly (entorno.json's `vuelo`, or a grant from another feature) — said once in the log.
   * Everything else queues for the next step (ORDENES_TICK_MAX per tick; the rest wait their turn, in order). */
  ordenar(entity: number, orden: Orden, rechazo?: (motivo: string) => void): boolean;
  /** jetpack: grant or take back flight for ONE avatar, whatever the world's `vuelo` says (a worn backpack, a potion, a rank). Taking it back does not land
   * them: pair it with `ordenar(e, { volar: false })`. The instance forgets the grant when the avatar leaves. Never throws. */
  concederVuelo(entity: number, concede: boolean): void;
  /** MOV1: may this avatar fly now: the world's `vuelo` (nadie, constructores, todos) or a grant (`concederVuelo`). Read-only; the order itself (`ordenar`) checks it again. */
  puedeVolar(entity: number): boolean;
  /** condiciones/c5: is this person still inside the bubble, reading the world's norms? Nothing may touch them while they are (the instance refuses
   * `empujar`, `quieto` and `sentar` on them already; a feature that hurts or moves people another way asks this first). Always false with the gate off. */
  leyendoNormas(entity: number): boolean;
  /** MIS-248: tell the world's book of events that something happened (`aventura.paso`, `criatura.abatida`…). World-level facts only: the book has no field for a person and refuses one. Off (book not switched on) = nothing happens; never throws. */
  hecho(tipo: string, datos?: Record<string, unknown>): void;
  /** asiento: is this person seated now? The simulation stands them up by itself on a stick or a jump (or a push): a feature that seats people asks this to know they left the seat. */
  sentado(entity: number): boolean;
  /** impulso: is this person standing on the floor (the simulation's `onFloor`: not rising, not falling)? The jump and the air dash ask it. true on a server that cannot tell. */
  enSuelo(entity: number): boolean;
  /** misiones: what this person asked their body to do in the LAST step the simulation applied: the stick on the floor plane (-1 to 1), run held, jump pressed. null = no command arrived that tick (the body did not step) or nobody is there. Read it in `onTick`. Command + `position` tells doing from being moved (a lift, a blast, a teleport). */
  mando(entity: number): Mando | null;
  /** impulso: the dashes the simulation made in its LAST step (from, to; metres), from a dash input or a `{ impulso }` order. Read it in `onTick` (it runs after the step); the list is the same for every feature until the next step. */
  impulsos(): readonly Impulso[];
  /** trepar: the climbing the simulation did in its LAST step (who, going up the face or mantled on top, where; metres). Read it in `onTick`. */
  trepas(): readonly Trepa[];
  /** trampolin: the jump-pad launches the simulation made in its LAST step (who, which pad). The launch is decided inside the step (sim 12), the same code the owner's page predicts with. Read it in `onTick`. */
  lanzamientos(): readonly Lanzamiento[];
  /** trepar: hold (on) or release (off) the climb button for an avatar that has no hands on a page (an agent). false = the world's climbing is off or the avatar is not here. */
  trepar(entity: number, on: boolean): boolean;
  /** burbujas: tell the voice relay which bubble each person is in (null = none: the relay is as it always was). The relay decides, per frame, on this table; the feature keeps it up to date once per tick. */
  vozBurbujas(v: VozBurbujas | null): void;
  /** subtitulos: tell the voice relay that this person reads captions (true) or no longer does (false). Only a flag: nothing is stored about the person. */
  vozSubtitulos(entity: number, leen: boolean): void;
  /** subtitulos: how many people who read captions were sent this speaker's voice in the last two seconds (the relay's own choice of who hears: cap, bubbles, silence, stage). 0 when nobody. */
  vozLectores(entity: number): number;
  /** consola-ia: tell the voice-clip relay who stands inside which AI's bubble (null = nobody: clips are refused). The relay lets a person's clip through only to the AI whose bubble holds them. */
  vozIA(dentro: ((ia: number, quien: number) => boolean) | null): void;
  /** M6 h13: every player within `radio` metres (3D, feet to feet+y) of a point — the house's hand for "who is near
   * this spot" (a pressure plate, an explosion, a gathering point); M20's scripts will use it too. `capas` is reserved
   * for M20's object catalog: today only players exist here ("jugador"), so it has no effect yet, same shape as a
   * feature declaring a layer later would expect. */
  overlapSphere(x: number, y: number, z: number, radio: number, capas?: readonly string[]): number[];
  /** M6 h13: a standing sphere zone (metres); returns its id (pass it to zonaQuitar when the feature is done with it,
   * e.g. a quest step that ends). Every zone a feature registers is checked every tick against every connected
   * player; who crosses it fires onZona. A zone a feature never removes lives for the server's life — keep the count
   * small (tens, not thousands: M20 will want a spatial index for more). */
  zona(forma: { x: number; y: number; z: number; radio: number }): string;
  /** M6 h13: stop checking a zone (its id from `zona`). Players inside it do NOT get a `sale` first — if that matters, call
   * `overlapSphere` yourself first and emit it as a feature event. */
  zonaQuitar(id: string): void;
  /** M6 h13: "entra" on the first tick inside a zone, "sale" on the first tick outside or missing from players().
   * On disconnect, leave() fires "sale" for each zone that still lists the player, before onLeave and without
   * waiting for the next tick. Order across zones is not guaranteed. */
  onZona(fn: (entity: number, zona: string, tipo: "entra" | "sale") => void): void;
};
/** What a piece is given to build itself from a world's folder (`entorno/`), once, when the server starts. */
export type WorldData = {
  /** The parsed file, or undefined when the world has none. Read once per start, whoever asks. */
  read(file: string): unknown;
  log(line: string): void;
  /** The folder itself, for what the running piece reads or saves later; no `escribir` = no folder to write in. */
  io: { leer(file: string): unknown; escribir?: (file: string, data: unknown, o?: { nuevo?: boolean }) => void };
  /** The world's language (ficha.json `idioma`); omitted = the house's. */
  language?: string;
  /** What the server lends to the pieces that need it (by name; each piece knows the type of its own). */
  services: Readonly<Record<string, unknown>>;
  /** One instance per world of something several pieces share: the first caller makes it. */
  shared<T>(key: string, make: () => T): T;
};
/** A piece's own files: which ones of `entorno/` it reads (each one is in the registry of formats) and how it is built with them. */
export type WorldPart = {
  files: readonly string[];
  /** The piece built with this world's data, or undefined to keep the house one. */
  load(world: WorldData): ServerPart | undefined;
};
/** What a piece checks of its own files in `aventura/<folder>/` with no server running (`node tools/aventura.ts`). */
export type AdventureCheck = {
  folder: string;
  check(files: { fichero: string; texto: string }[]): { summary?: string; problems: string[] };
};
export type ServerPart = { feature: Feature; side: "server"; setup: (api: ServerApi) => void; world?: WorldPart; adventure?: AdventureCheck };
export const serverPart = (feature: Feature, setup: (api: ServerApi) => void, world?: WorldPart): ServerPart => ({ feature, side: "server", setup, ...(world && { world }) });
