// The page side of the plug: the view it lends, what a piece is given (ClientApi) and ClientRuntime. No DOM.
import { defineSchema, validate } from "../../schema/src/index.ts";
import { MSG } from "../../net/src/index.ts";
import { tx } from "./idioma.ts";
import { alAlcanceEnAltura, tarjetaOculta } from "./declaracion.ts";
import type { Feature, Importance, Role, Sound } from "./declaracion.ts";
import { decodeCatalog, decodeFeatureMessage, decodeState, encodeFeatureMessage, featureIndex } from "./catalogo.ts";
import type { Catalog, CatalogEntry } from "./catalogo.ts";
import type { Msg } from "./servidor-api.ts";

export type HiloCable = {
  id: string; elegido: boolean; opacidad: number;
  origen: { x: number; y: number; z: number };
  curva: readonly { x: number; y: number; z: number }[];
  estilo: { color: string; apagado: boolean; visible: boolean; numero: number; icono?: string; verbo?: string };
};
export type ViewHooks = {
  /** Builder only. An empty path is a numbered badge; an empty list clears the preview. */
  hilos?(lista: readonly HiloCable[], pulso?: string): void;
  label(entity: number, text: string, ms: number): void;
  bounce(entity: number, ms: number): void;
  /** sim 10: a dash's trail between two points of the world (metres, feet height): a few fading after-images, gone in well under a second. `quieto` = «reduce motion»: one still ribbon that only fades. Optional: a view that cannot draw it skips it. */
  estela?(e: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; quieto?: boolean; retrasoMs?: number }): void;
  /** A column of light with a text at a world point (metres) for `ms`. Optional: a view that cannot draw it just skips it. */
  beacon?(x: number, z: number, text: string, ms: number): void;
  /** V1: an event as a person hears and reads it (the page puts it in an aria-live region; V3 speaks it). */
  announce?(a: Announcement): void;
  /** N2: the current value of a setting this feature declared (`<feature>.<id>`, e.g. "despertar.columna"); undefined
   * when the page has no settings menu. Read it when you need it (pull); the person may change it at any time. */
  ajuste?(id: string): string | number | boolean | undefined;
  /** H1: put a thing in the world (a model by its sha256, placed in metres and degrees), move it, or take it away
   * (`null`). The page decides where the file comes from (today `/a/<sha256>.glb` on the instance's server). */
  camaraMundo?(datos: string): void;
  place?(key: string, o: PlacedObject | null): void;
  /** Floor square, in metres. A flash briefly overrides its current colour; null removes it. */
  marcaSuelo?(key: string, p: { x: number; y: number; z: number; lado: number; color: number } | { destello: number; ms: number } | null): void;
  /** A standing figure: a house avatar (VRM, by its catalogue id) drawn as a still person at a place, `alto` metres tall (its head top), turned `ry` degrees,
   * clickable like a placed thing under the same `key`. The file loads late, so the answer is `true` only once the figure is DRAWN: until then (and for ever when this
   * page has no avatars or the file failed) it is `false` and the feature draws its own stand-in; `listo` is called once when the file arrived or failed, to ask again.
   * `null` takes it away. Optional: a view without it answers nothing and the feature keeps its stand-in. */
  figura?(key: string, f: FiguraVista | null, listo?: () => void): boolean;
  /** A figure takes a blow: a short lean back (ignored while it is not drawn; a feature asks only when «reduce motion» is off). */
  figuraGolpe?(key: string): void;
  /** H1: where this player is now (metres), so a feature can put things in front of them. */
  here?(): { x: number; y: number; z: number } | null;
  /** a flat black-and-white shape made by code at a world point — a clock, a cube, a slab or a zone's floor — in a state (off / starting / on / fail); `null` takes it away. */
  forma?(key: string, f: { forma: "reloj" | "cubo" | "losa" | "suelo" | "perfil" | "uso" | "estante" | "tableta" | "tablero" | "proyecto" | "guia"; x: number; z: number; estado: "off" | "starting" | "on" | "fail"; rumbo?: number; mano?: number; ancho?: number; fondo?: number; discontinuo?: boolean; luces?: boolean[]; nivel?: number; columnas?: { n: number; top: string[] }[] } | null): void;
  /** move a flat shape that is already there (the guide walks) without rebuilding it. */
  moverForma?(key: string, x: number, z: number, rumbo: number): void;
  /** A blow's number rising from a point of the world and fading (floating combat text); `grande` = a critical, `quieto` = «reduce motion» (it does not rise). Optional: a view that cannot draw it skips it. */
  numero?(p: { x: number; y: number; z: number; texto: string; color?: string; grande?: boolean; quieto?: boolean }): void;
  /** J3: the name over an avatar (null takes it away). The page decides from how far it is drawn. */
  nameTag?(entity: number, text: string | null): void;
  /** J3: a speech bubble over an avatar for `ms` (several lines; the latest replaces the one before). */
  bubble?(entity: number, text: string, ms: number): void;
  /** J5: a name that stays over a thing (a person you can talk to), facing whoever looks; `null` takes it away. U14 (4),
   * optional: `sub` = a second, smaller line under the name (a person's trade); `mark` = «!» (something for you now) or
   * «✓» (done) above it. The page redraws a label only when its text or mark changes. */
  tag?(key: string, t: { text: string; x: number; y: number; z: number; sub?: string; mark?: "!" | "?" | "✓" | ""; plano?: boolean; tope?: number; siempre?: boolean } | null): void;
  /** P4: an evidence marker over a thing — a yellow plate with a black number (1–16) that always faces whoever looks, drawn on this
   * page only, from (x, y, z) up (its tip points at that spot); `null` takes it away. Same number = only moved. */
  marcador?(key: string, t: { n: number; x: number; y: number; z: number } | null): void;
  /** H4: the zone's environment (sky, sun, fog, wind, ground, tone) by field name — features/entorno; render/entorno.ts reads it. */
  entorno?(valores: Msg): void;
  /** N4: the world's low-poly nature (relief, trees, grass) by field name — features/naturaleza; render/naturaleza/naturaleza.ts builds it. */
  naturaleza?(valores: Msg): void;
  /** H2: the world's espacio base (luminous line mesh, empty night) by field name — features/espaciobase; render/espacio-base/espacio-base.ts draws it. */
  espacioBase?(valores: Msg): void;
  /** H4/H8: an element of the world (water, fire, smoke, dust) by key, or `null` to take it away — features/elementos. */
  elemento?(key: string, valores: Msg | null): void;
  /** N18: what a person wears — a model by its sha256 in a hand or on the head (features/bienes) — or `null` to take it off. */
  lleva?(entity: number, p: { model: string; donde: "mano" | "cabeza" | "espalda"; nombre?: string } | null, ranura?: "arma" | "izquierda"): void;
  /** jetpack v2: a person's body pose besides the clips — "vuelo" (tilted forward, arms back, legs together) or `null` for the normal ones. */
  postura?(entity: number, p: "vuelo" | null): void;
  /** ANI1: a person is down (the server says so: features/derribado): the page lies their avatar on the floor for as long as it lasts, on every screen that sees them; `false` stands them up. */
  derribado?(entity: number, si: boolean): void;
  /* t_31e1f7ea: `ranura: "arma"` = the weapon of the inventory, in the right hand; it does not replace a good worn in the hand (features/bienes), that one is not drawn while a weapon is held. */
  /** D-045: the page goes dark at once and comes back to the world over `ms` (the server put this person somewhere else). */
  fundido?(ms: number): void;
  /** J7b: play a move on an avatar (its clips by name, how it ends), or stop it (`null`). Returns false when this view
   * cannot play it there (no VRM for that avatar): the feature then shows a label instead. */
  movimiento?(entity: number, m: MovimientoVista | null): boolean;
  /** Ask for these moves' clips ahead (the page fetches a clip only when someone first plays it): a feature that is about to play a move often calls this once. */
  precargarMovimientos?(clips: readonly string[]): void;
  /** asiento: make a standing avatar face `rumbo` (radians, atan2(dx, dz)); `undefined` = walk-driven again. */
  orientar?(entity: number, rumbo: number | undefined): void;
  /** S6: play a house sound the SERVER chose (features/sonido): its catalogue id, the seed every page shares (same
   * variant, same pitch, same instant), where it is in metres (`null` = in the head: no panner, the interface and the
   * notices) and the text whoever does not hear reads. Returns false when this view cannot play it (no Web Audio, the
   * table has not arrived, an id it does not know): the feature then only records it. */
  sonido?(s: { id: string; semilla: number; donde: { x: number; y: number; z: number } | null; texto: string }): boolean;
  /** Y25: true while «reduce motion» is on (the engine setting `accesibilidad.menosMovimiento`; its default follows the system's
   * prefers-reduced-motion and the person may force it). Pull it when you are about to shake, flash or pause something: with it on,
   * skip that, and keep the text and the sound. A view without a settings menu says nothing (undefined = motion allowed). */
  movimientoReducido?(): boolean;
  /** Y25: hold the picture still for this many frames (the page clamps it to 2-5 and ignores it in VR/AR). Presentation only:
   * the 20 Hz ticks, the network and the simulation go on. */
  pausa?(fotogramas: number): void;
  /** EFX2: visual effects any feature may ask for (docs/extender/efectos.md). Purely visual — nothing here touches the simulation or the
   * fingerprint — and they obey the rules themselves: no view shake with «reduce motion» or inside a headset (always, not a setting);
   * with «reduce motion» a hit mark does not grow or throw sparks, it only fades. The number, the sound and the announcement are the
   * caller's and always stay. Optional: a view that cannot draw them skips them. */
  efectos?: EfectosVista;
};
/** EFX2: a shake's size (small: vertical, 0.18 s · medium: + sideways, 0.3 s · large: + a little roll, 0.46 s · continuous: a rumble, mostly vertical, 2.2 s). */
export type TamanoSacudida = "pequena" | "mediana" | "grande" | "continua";
/** EFX2: a hit's strength: normal (the mark lives 220 ms) or strong (320 ms, bigger). */
export type FuerzaGolpe = "normal" | "fuerte";
export type EfectosVista = {
  /** Shake the WORLD view (the page's HUD, map and bars stay still). Never in a headset, never with «reduce motion». */
  sacudir(tam: TamanoSacudida): void;
  /** A crisp mark with a dark backing, a ring and sparks AT a world point (metres); it never hides what it marks. */
  marcaGolpe(punto: { x: number; y: number; z: number }, fuerza?: FuerzaGolpe): void;
  /** Ask for the effects' drawing code ahead (a fight calls it once when it first hears of fighting), so the first mark does not wait. */
  precargar?(): void;
  /** EFX4: an explosion in four beats at a world point (metres): flash, fireball, black smoke, gone in 1.5 s. `sitio` "suelo" (default; a shock ring
   * on the ground) or "aire" (a ring facing the viewer); `tamano` 0.5–3 (1 = a barrel). Whoever is near feels a view shake through `sacudir`. */
  explosion?(punto: { x: number; y: number; z: number }, sitio?: "suelo" | "aire", tamano?: number): void;
};
/** J7b: a move as the view plays it (features/gestos/movimientos.ts has the list). */
export type MovimientoVista = { id: string; clips: readonly string[]; modo: "una" | "bucle" | "quedarse"; hastaS: number; viva: boolean; apoya?: boolean; suelo?: boolean; sujeto?: boolean /* held by its owner (a seat): walking does not end it */ };
/** A standing figure (`view.figura`): which house avatar, where its feet stand (m), which way it faces (degrees, 0 = +z) and how tall it is (m). */
export type FiguraVista = { avatar: string; x: number; y: number; z: number; ry: number; alto: number };
/** H1: a thing in the world as the page draws it. Rotation in degrees, applied yaw (ry), then pitch (rx), then roll (rz). */
export type PlacedObject = { model: string; x: number; y: number; z: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number; animate: boolean;
  /** U10 (optional): what it is (modelo = a .glb; imagen, video: a plane; sonido: a sphere of sound, radius = sx), the file's
   * extension, hidden while playing (a sphere), and volume 0-1. Without them: a .glb model. */
  kind?: "modelo" | "imagen" | "video" | "sonido" | "trazo"; ext?: string; hidden?: boolean; volume?: number;
  /** Shared world file, never permission to copy a live stream. */
  fuenteVideo?: { id: string; espejo: boolean; audio?: boolean; soloAudio?: boolean; reloj?: { sonando: boolean; desdeMs: number; ms: number } };
  /** U11 (optional): who hears it (burbuja: inside the bubble; zona, todos: everyone, at the same volume) and a video's bubble radius (m). */
  reach?: "burbuja" | "zona" | "todos"; radius?: number; bus?: "musica" | "efectos" | "ambiente";
  /** N22 (optional): part of the room (pinned or backdrop: the hall you stand in), downloaded before anything else. */
  sala?: boolean;
  /** t_e41c0a12: pinned (fijado) — the renderer may merge it with the other pinned things by material. */
  fijo?: boolean;
  /** P2 (optional): a person who lives — see `Vida`. Local to this page; nothing is sent. */
  vida?: Vida;
  /** Optional: it turns by itself, `vpm` turns a minute around its own axis `eje` (the page does it frame by frame; nothing is sent). */
  gira?: { eje: "x" | "y" | "z"; vpm: number };
  /** TEX1 (optional): the fabric it is dressed in (a key of features/objetos/telas.json); the page loads its texture only then. */
  tela?: string };
/** P2: how a placed person is alive on this page (the render does the frames; the feature only says what it wants). `id` seeds its
 * own phase (never in sync with the next); `reposo`: breathes and shifts its weight (or plays the model's idle clip); `mira`: turns its
 * body toward you when you are within this many metres (0 = never; the yaw it was placed with is where it goes back to); `atiende`:
 * keeps facing you whatever the distance (a conversation is open); `camina`: if this placement moves it a short way (≤ 10 m), it walks
 * there at ≤ 1.4 m/s instead of popping. `andando` (P16, a person on a round): the page places her again every frame she moves, so the render does
 * not walk her itself or snap her yaw on each placement; `true` while she walks (the walking clip and the turn toward where she goes), `false`
 * while she stands. Absent = as before. */
export type Vida = { id: string; reposo: boolean; mira: number; atiende?: boolean; camina?: boolean; andando?: boolean };
export const NO_VIEW: ViewHooks = { label() {}, bounce() {} };
/** An event as a person hears and reads it (V1). `at` in metres; `who` = the entity it is about. */
export type Announcement = { feature: string; event: string; text: string; sound: Sound; importance: Importance; at?: { x: number; z: number }; who?: number;
  /** The English of `text` when the source text is Spanish and the page gave its table (`ClientHost.avisosEn`), filled in. Not enumerable: the log and the tests see only the source. */ readonly en?: string };
/** A thing in the world as a screen reader or an agent reads it (V1). */
export type CardView = { feature: string; key: string; role: Role; name: string; description?: string; importance: Importance; actions: string[]; at?: { x: number; z: number };
  /** P4b: the description in English when the card declares it (`Card.en`). Not enumerable: a card compared or serialised is what it always was; a page in English reads `c.en?.description ?? c.description`. */
  readonly en?: { description?: string } };
/** J4: a thing in reach as the page offers it: «E: <prompt>»; `use(feature, key)` sends its intent.
 * `hold` (seconds, J4 mantener-pulsado): undefined/0 = fires at once; otherwise the page must hold the key/button/
 * trigger that long (showing a progress ring) before it sends the intent.
 * `at` (P15): where the thing is for THIS player (metres; `y` only when its state has a numeric `y`), so the page can pick the one
 * the player looks at (apps/plaza/interactuar-mirada.ts) and mark it in the world;
 * `role` = its card's role (a person is circled at the chest, a thing near its base). */
export type Reachable = { feature: string; key: string; intent: string; prompt: string; name: string; distance: number; hold?: number; at?: { x: number; z: number; y?: number }; role?: Role };
/** Fill `{field}` holes with the values (`{key}` = the state key). Unknown holes stay as they are. */
export const fillTemplate = (t: string, values: Record<string, unknown>): string => t.replace(/\{([a-zA-Z0-9]+)\}/g, (all, k) => (values[k] === undefined ? all : String(values[k])));
/** `disponible`: asked by the page when the state changes; false = the button is not shown (the `hidden` attribute), because the action is not possible now. None = always shown. */
/** The longest `Action.description`: one short line, as the Book's Actions page shows it under the name. */
export const DESCRIPCION_ACCION_MAX = 70;
/** `description`: ONE short line (≤ DESCRIPCION_ACCION_MAX characters, es + en through `tx`, written as a getter so a language change shows) saying what the action does;
 * the Book's Actions page prints it next to the name, so declare it for every action. `describe` stays the longer tooltip. */
export type Action = { feature: string; id: string; label: string; key?: string; describe?: string; description?: string; run: () => void; disponible?: () => boolean;
  /** sim 10: milliseconds of cooldown left for this action (0 = ready); the page shades its button and says «recharging N s». */ restante?: () => number };
export type ClientApi = {
  readonly id: string;
  on(event: string, fn: (msg: Msg) => void): void;
  /** Ask the server. Refused (with the reason) before the catalog arrives or if the server lacks it. */
  send(intent: string, msg: Msg): { ok: true } | { ok: false; why: string };
  state: { get(key: string): Msg | undefined; keys(): string[]; onChange(fn: (key: string, value: Msg | undefined) => void): void };
  /** funciones/f2: read-only look at the shared state ANOTHER feature's server part published (what this page was told), and a way to hear it change.
   * For a piece that follows a world switch (dardos and pesca hide when `funciones` says they are off). A feature the server lacks reads as empty. */
  estadoDe(feature: string): { get(key: string): Msg | undefined; keys(): string[]; onChange(fn: (key: string, value: Msg | undefined) => void): void };
  /** Something the player can do: a key on desktop, a button on touch screens (the page draws it). */
  action(a: Omit<Action, "feature">): void;
  self(): number;
  /** Which join this is: it grows each time the page enters (a reconnection starts from nothing on the server). 0 = not in yet. */
  conexion?(): number;
  readonly view: ViewHooks;
  /** P2: where THIS player finds one of your state's entries (a person who stands elsewhere for them): `reachable()`, `cards()` and the
   * map use it instead of the entry's own x, z (and y, when given) until you pass `null`. The state itself is shared and stays as it was. */
  lugar(key: string, p: { x: number; z: number; y?: number } | null): void;
};
export type ClientPart = { feature: Feature; side: "client"; setup: (api: ClientApi) => void };
export const clientPart = (feature: Feature, setup: (api: ClientApi) => void): ClientPart => ({ feature, side: "client", setup });
export type ClientHost = { send(bytes: Uint8Array): void; self(): number; view?: ViewHooks;
  /** The English notices (avisos-en.ts), keyed «<feature>.<event>». The page hands them in: the AI bridge never reads `Announcement.en`, so the table stays out of its bundle. */
  avisosEn?: Readonly<Record<string, string>> };

export class ClientRuntime {
  catalog: Catalog | null = null;
  private conexiones = 0; // catalogs received: one per join
  readonly log: { feature: string; event: string; msg: Msg }[] = []; // last 32 events: for checks and agents
  readonly announcements: Announcement[] = [];                         // last 32, as a person hears them (V1)
  readonly warnings: string[] = [];
  readonly stats = { events: 0, bad: 0, sent: 0, refused: 0, errors: 0 };
  private readonly host: ClientHost;
  private readonly local: Feature[] = [];
  private readonly listeners = new Map<string, ((msg: Msg) => void)[]>();          // "feature.event"
  private readonly changes = new Map<string, ((k: string, v: Msg | undefined) => void)[]>();
  private readonly mirror = new Map<string, Map<string, Msg>>();
  /** U10: grows on every shared-state change this page hears (the session rebuilds the solid boxes when it moves). */
  stateVersion = 0;
  /** U10: every shared-state entry of every feature, as [key, value] (keys prefixed by the feature id). */
  *allState(): Generator<[string, Msg]> { for (const [f, t] of this.mirror) for (const [k, v] of t) yield [`${f}:${k}`, v]; }
  private readonly acts: Action[] = [];
  private readonly lugares = new Map<string, { x: number; z: number; y?: number }>(); // P2: `<feature>:<key>` → where this player finds it
  private byIndex: CatalogEntry[] = [];
  private readonly taps: ((feature: string, event: string, msg: Msg) => void)[] = [];

  constructor(parts: readonly ClientPart[], host: ClientHost) {
    this.host = host;
    for (const p of parts) {
      const f = p.feature;
      if (f.issues.length) { this.warnings.push(`'${f.id}' no se carga: ${f.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`); continue; }
      this.local.push(f);
      this.mirror.set(f.id, new Map());
      try { p.setup(this.api(f)); } catch (e) { this.stats.errors++; this.warnings.push(`'${f.id}' falló al arrancar: ${String((e as Error)?.message ?? e)}`); }
    }
  }

  private api(f: Feature): ClientApi {
    const id = f.id, host = this.host;
    return {
      id,
      on: (event, fn) => {
        if (!f.events?.[event]) this.warnings.push(`'${id}': on('${event}') no está en events`);
        const k = `${id}.${event}`; this.listeners.set(k, [...(this.listeners.get(k) ?? []), fn]);
      },
      send: (intent, msg) => this.send(id, intent, msg),
      state: {
        get: (key) => this.mirror.get(id)?.get(key),
        keys: () => [...(this.mirror.get(id)?.keys() ?? [])],
        onChange: (fn) => { this.changes.set(id, [...(this.changes.get(id) ?? []), fn]); },
      },
      estadoDe: (otra) => ({
        get: (key) => this.mirror.get(otra)?.get(key),
        keys: () => [...(this.mirror.get(otra)?.keys() ?? [])],
        onChange: (fn) => { this.changes.set(otra, [...(this.changes.get(otra) ?? []), fn]); },
      }),
      action: (a) => { this.acts.push(Object.defineProperty(Object.defineProperties({} as Action, Object.getOwnPropertyDescriptors(a)), "feature", { value: id, enumerable: true, writable: true, configurable: true })); }, // descriptors, not a spread: a `get label()` stays live, so the bar re-reads it when the language changes
      self: () => host.self(),
      conexion: () => this.conexiones,
      lugar: (key, p) => this.ponerLugar(id, key, p),
      get view() { return host.view ?? NO_VIEW; }, // read on each use: the page may attach its view later
    };
  }

  actions(): readonly Action[] { return this.acts; }

  private ponerLugar(feature: string, key: string, p: { x: number; z: number; y?: number } | null): void {
    const k = `${feature}:${key}`, antes = this.lugares.get(k);
    if (!p ? !antes : antes && antes.x === p.x && antes.z === p.z && antes.y === p.y) return;
    if (p) this.lugares.set(k, { x: p.x, z: p.z, ...(p.y === undefined ? {} : { y: p.y }) }); else this.lugares.delete(k);
    this.stateVersion++; // the map's cards are rebuilt
  }

  /** P4: hear every event of every feature the server runs, without a client part (agents read the catalog, not code). */
  tap(fn: (feature: string, event: string, msg: Msg) => void): void { this.taps.push(fn); }

  /** V1: every thing the features put in the world, as a screen reader or an agent reads it. */
  cards(): CardView[] {
    const out: CardView[] = [];
    for (const f of this.catalog?.features ?? []) {
      const c = f.state?.card;
      if (!c) continue;
      for (const [key, v] of this.mirror.get(f.id) ?? []) {
        if (tarjetaOculta(c, v)) continue; // hiddenWhen: not listed for screen readers nor agents
        const vals = { key, ...v };
        const name = fillTemplate(c.name, vals).trim();
        if (!name) continue; // H1: no name = decorative (like alt=""): not listed for screen readers nor agents
        const card: CardView = { feature: f.id, key, role: c.role, name, importance: c.importance ?? 1, actions: c.actions ?? [] };
        if (c.description) card.description = fillTemplate(c.description, vals);
        if (c.en?.description) Object.defineProperty(card, "en", { value: { description: fillTemplate(c.en.description, vals) }, enumerable: false });
        const L = this.lugares.size ? this.lugares.get(`${f.id}:${key}`) : undefined; // P2
        if (c.at) card.at = L ? { x: L.x, z: L.z } : { x: Number(v[c.at[0]]), z: Number(v[c.at[1]]) };
        out.push(card);
      }
    }
    return out;
  }

  /** The shared state of one feature as this page knows it (for the page, checks and agents). */
  stateOf(feature: string): ReadonlyMap<string, Msg> { return this.mirror.get(feature) ?? new Map(); }

  /** J4: the things a person at (x, z) can use right now (each within its interact radius), nearest first. With `y` (the
   * feet's height, metres), a thing whose state has a `y` counts only within ALCANCE_ALTURA_M of it (a floor above is out). */
  reachable(x: number, z: number, y?: number): Reachable[] {
    const out: Reachable[] = [];
    for (const f of this.catalog?.features ?? []) {
      const c = f.state?.card, it = c?.interact;
      if (!c || !it || !c.at) continue;
      for (const [key, v] of this.mirror.get(f.id) ?? []) {
        if (tarjetaOculta(c, v)) continue; // hiddenWhen: not offered
        const r = typeof it.radius === "number" ? it.radius : Number(v[it.radius]);
        const L = this.lugares.size ? this.lugares.get(`${f.id}:${key}`) : undefined; // P2: where THIS player finds it
        const ax = L ? L.x : Number(v[c.at[0]]), az = L ? L.z : Number(v[c.at[1]]), ay = L?.y ?? v.y;
        const d = Math.hypot(ax - x, az - z);
        if (!(r > 0 && d <= r) || (y !== undefined && !alAlcanceEnAltura(y, L?.y ?? v.y))) continue; // J4: a thing whose radius field is 0 is not offered (e.g. carried)
        const vals = { key, ...v };
        out.push({ feature: f.id, key, intent: it.intent, prompt: fillTemplate(it.prompt, vals), name: fillTemplate(c.name, vals).trim(), distance: d, role: c.role, ...(it.hold ? { hold: it.hold } : {}), at: { x: ax, z: az, ...(typeof ay === "number" && Number.isFinite(ay) ? { y: ay } : {}) } });
      }
    }
    return out.sort((a, b) => a.distance - b.distance);
  }

  /** Does this feature's card declare something to use from close by? */
  interactive(feature: string): boolean { return !!this.catalog?.features.find((f) => f.id === feature)?.state?.card?.interact; }

  /** J4: use a thing (talk, take, open): sends the intent its card declares, with its key. The server checks the reach. */
  use(feature: string, key: string): { ok: true } | { ok: false; why: string } {
    const it = this.catalog?.features.find((f) => f.id === feature)?.state?.card?.interact;
    if (!it) { this.stats.refused++; return { ok: false, why: tx(`'${feature}' has nothing to use from close by`, `'${feature}' no tiene cosas que se usen de cerca`) }; }
    return this.send(feature, it.intent, { [it.key]: key });
  }

  send(feature: string, intent: string, msg: Msg): { ok: true } | { ok: false; why: string } {
    const refuse = (why: string) => { this.stats.refused++; return { ok: false as const, why }; };
    if (!this.catalog) return refuse(tx("the server's catalogue has not arrived yet", "todavía no hay catálogo del servidor"));
    const e = this.byIndex.find((x) => x.feature === feature && x.kind === "intent" && x.name === intent);
    if (!e) return refuse(tx(`the server does not have '${feature}.${intent}'`, `el servidor no tiene '${feature}.${intent}'`));
    const v = validate(defineSchema(`${feature}.${intent}`, 1, e.fields), msg);
    if (!v.ok) return refuse(v.issues.map((i) => `${i.path}: ${i.message}`).join("; "));
    this.host.send(encodeFeatureMessage(e.index, e.fields, v.value));
    this.stats.sent++;
    return { ok: true };
  }

  /** U1R: the page joined the world AGAIN (a reconnection): what it mirrors is forgotten, each forgotten entry told to its feature as a deletion, because the
   * server is about to send the whole shared state afresh and anything that was taken away while the page was cut off must not stay. Events, listeners and the
   * catalog stay as they are (the new CATALOG replaces the catalog). */
  reiniciar(): void {
    const antes = [...this.mirror].map(([f, t]) => [f, [...t.keys()]] as const);
    this.mirror.clear(); this.stateVersion++;
    for (const [f, claves] of antes) for (const k of claves) for (const fn of this.changes.get(f) ?? []) { try { fn(k, undefined); } catch { this.stats.errors++; } }
  }

  /** CATALOG, FEATURE or STATE from the server. Returns false if it is not one of those. */
  receive(bytes: Uint8Array): boolean {
    const type = bytes[0];
    if (type === MSG.CATALOG) {
      const c = decodeCatalog(bytes);
      if (!c) { this.stats.bad++; return true; }
      this.catalog = c; this.conexiones++;
      this.byIndex = c.features.flatMap((f) => [...f.intents, ...f.events]).sort((a, b) => a.index - b.index);
      for (const f of this.local) {
        const s = c.features.find((x) => x.id === f.id);
        if (!s) this.warnings.push(`el servidor no tiene '${f.id}': sus acciones no harán nada`);
        else if (s.version !== f.version) this.warnings.push(`'${f.id}': aquí versión ${f.version}, en el servidor ${s.version}; leo con la del servidor`);
      }
      return true;
    }
    if (type === MSG.FEATURE) {
      const e = this.byIndex[featureIndex(bytes)];
      const msg = e && e.kind === "event" ? decodeFeatureMessage(bytes, e.fields) : null;
      if (!e || !msg) { this.stats.bad++; return true; }
      this.stats.events++;
      this.log.push({ feature: e.feature, event: e.name, msg }); if (this.log.length > 32) this.log.shift();
      const an = e.announce;
      if (an && an !== "silent") {
        const a: Announcement = { feature: e.feature, event: e.name, text: fillTemplate(an.text, msg), sound: an.sound, importance: an.importance ?? 1 };
        if (an.at) a.at = { x: Number(msg[an.at[0]]), z: Number(msg[an.at[1]]) };
        if (an.who) a.who = Number(msg[an.who]);
        const ingles = this.host.avisosEn?.[`${e.feature}.${e.name}`]; if (ingles) Object.defineProperty(a, "en", { value: fillTemplate(ingles, msg), enumerable: false });
        this.announcements.push(a); if (this.announcements.length > 32) this.announcements.shift();
        try { this.host.view?.announce?.(a); } catch { this.stats.errors++; }
      }
      for (const fn of this.listeners.get(`${e.feature}.${e.name}`) ?? []) { try { fn(msg); } catch { this.stats.errors++; } }
      for (const fn of this.taps) { try { fn(e.feature, e.name, msg); } catch { this.stats.errors++; } }
      return true;
    }
    if (type === MSG.STATE) {
      const c = this.catalog;
      const s = c ? decodeState(bytes, (pos) => c.features[pos]?.state?.fields ?? null) : null;
      const f = s && c ? c.features[s.pos] : undefined;
      if (!s || !f) { this.stats.bad++; return true; }
      let table = this.mirror.get(f.id);
      if (!table) this.mirror.set(f.id, (table = new Map()));
      if (s.value) table.set(s.key, s.value); else table.delete(s.key);
      this.stateVersion++;
      for (const fn of this.changes.get(f.id) ?? []) { try { fn(s.key, s.value ?? undefined); } catch { this.stats.errors++; } }
      return true;
    }
    return false;
  }
}
