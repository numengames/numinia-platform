// What a feature declares (messages, state, card) and the checks that turn it into a Feature. Accessibility (V1) is part of it.
import type { Issue } from "../../core/src/index.ts";
import type { Fields } from "../../net/src/index.ts";
import { validarEncendido } from "./encendido.ts";
import type { Encendido } from "./encendido.ts";
import { validarAjustes } from "./ajustes.ts";
import type { AjusteDecl } from "./ajustes.ts";
import { malPersonas } from "./personas.ts";
import type { Personas } from "./personas.ts";
import { API_VERSION } from "./api-piezas.ts";
import { checkCare } from "./intent-care.ts";
import type { IntentCare } from "./intent-care.ts";

export type Level = "base" | "mejorado" | "frontera";
export type Rate = { perSecond: number; burst: number };

/** MIS-293: how a person reaches a feature. interruptor = a live switch in a world; menu = a button or key in a menu the player sees;
 * construir = the Build panel or the Environment window beside it (whoever may build); fichero = only by editing the world's files; ninguna = built, no way in yet. `donde` names the menu, panel or file. */
export const ENTRADAS = ["interruptor", "menu", "construir", "fichero", "ninguna"] as const;
export type Entrada = { via: (typeof ENTRADAS)[number]; donde?: string };
export const ENTRADA_DONDE_MAX = 80;

// ---------- accessibility (V1): the same card feeds screen readers, the engine's voice and AI agents ----------
/** What a thing in the world is. Screen readers say it; agents filter by it. */
export const ROLES = ["persona", "puerta", "boton", "cartel", "objeto", "lugar", "salida", "criatura", "punto", "pantalla", "asiento"] as const;
/** The engine's sound set (V6 gives each a real sound). Every announcement has one: no notice without sound. */
export const SOUNDS = ["suave", "aviso", "exito", "error", "paso", "campana", "magia"] as const;
export type Role = (typeof ROLES)[number];
export type Sound = (typeof SOUNDS)[number];
/** 0 ambient · 1 normal · 2 important · 3 safety (V3 speaks the higher first and may cut the lower). */
export type Importance = 0 | 1 | 2 | 3;
/** What a person hears (sound) and reads (text) when an event happens. `{field}` puts a field's value in the text. */
export type Announce = { text: string; sound: Sound; importance?: Importance; at?: [string, string]; who?: string };
/** A thing a feature puts in the world (its shared state). `{key}` and `{field}` work in name and description. */
export type Card = { role: Role; name: string; description?: string; importance?: Importance; sound?: Sound; actions?: string[]; at?: [string, string]; interact?: Interact;
  /** The name of a `bool` state field: while it is true in an entry, that entry has no card (not in `cards()`, not in `reachable()`, not within `api.within`).
   * For a thing that is in the world's state but must not be perceived or used (a person the world's file hides until a button shows it). */
  hiddenWhen?: string;
  /** P4b: the English of the card's text, for a page in English (the text above is what an `es` page reads). Only the description: a name is data and is the same in both. Same `{field}` holes. */
  en?: { description?: string } };
/** The entry's value says it is hidden by its card's `hiddenWhen` field. */
export const tarjetaOculta = (c: Card | undefined, v: Record<string, unknown> | undefined): boolean => !!c?.hiddenWhen && v?.[c.hiddenWhen] === true;
/** J4: something a person uses from close by (talk to someone, take a thing, open a door). The page shows «E: <prompt>»
 * for the nearest one in reach (a button on touch screens) and sends `intent` with the thing's state key in the
 * intent's text field `key`; the server checks the distance again (`api.within`). `radius`: metres, or the name of a
 * numeric state field (each thing its own). */
export type Interact = { intent: string; prompt: string; radius: number | string; key: string;
  /** J4: seconds to hold the key/button/trigger before it fires (a progress ring while held); undefined/0 = instant. */
  hold?: number };
export const INTERACT_RADIUS_MAX = 16;   // J4: metres
export const INTERACT_SLACK_M = 1.5;     // J4: the server allows this much more than the page (latency, prediction)
/** Reach in height (vertical worlds): a thing whose state carries a numeric `y` (metres, its feet or its shelf) is in
 * reach only when the player's feet are within this many metres of it, so a person one floor up is out of reach from
 * below. The same number on the server (`api.within`) and on the page (`reachable`); a jump is 1.5 m. */
export const ALCANCE_ALTURA_M = 2.5;
/** The height rule: true when the thing has no `y` (any height) or the player stands within ALCANCE_ALTURA_M of it. A
 * player of unknown height stands on the ground (0). */
export const alAlcanceEnAltura = (playerY: number | undefined, thingY: unknown): boolean =>
  typeof thingY !== "number" || !Number.isFinite(thingY) || Math.abs((playerY ?? 0) - thingY) <= ALCANCE_ALTURA_M;
export type IntentDecl = { describe: string; fields: Fields; rate?: Rate; spoken: string } & IntentCare; // IntentCare: what an AI may do with it (intent-care.ts)
export type EventDecl = { describe: string; fields: Fields; announce: Announce | "silent" };
export type MessageDecl = { describe: string; fields: Fields; rate?: Rate; spoken?: string; announce?: Announce | "silent" };
export const SPOKEN_MAX = 40, ANNOUNCE_MAX = 140, CARD_NAME_MAX = 60;
/** What the simulation rebuilds when a feature's shared state moves (solid boxes need no declaration: they are seen in the values).
 * "pads": every set or delete moves `padsVersion`. "solidos": a set that changes an entry, or a delete, moves `solidsVersion`. */
export const AFECTA = ["pads", "solidos"] as const;
export type Afecta = (typeof AFECTA)[number];
export type FeatureDecl = {
  id: string;            // lowercase, e.g. "gestos"; it names the folder too
  version: number;       // bump it when a message or the state changes shape
  api?: number;          // the piece API version it was written for (API_VERSION); absent = not checked
  describe: string;      // one line for people and LLMs
  level?: Level;         // base (everyone) · mejorado · frontera (FUNCIONALIDADES.md)
  intents?: Record<string, IntentDecl>;    // client -> server: the verbs a player or an agent can use
  events?: Record<string, EventDecl>;      // server -> client
  state?: { describe: string; fields: Fields; card?: Card; persist?: boolean; tolerant?: boolean; radius?: number }; // tolerant: saved entries never stop a start (numbers over a limit are clipped on load, unreadable ones are hidden and kept on disk); ONLY for features that never reuse a key · radius (J9): things (entries set with `at`) reach players within it // shared state by key, replicated to every client; card = it is a thing in the world; persist = survives restarts (S4)
  store?: { describe: string; personas: Personas }; // `personas`: which keys are about one person, or false (personas.ts); S4: server-only data that survives restarts (inventories, who claimed what and when); never sent to pages
  entrada?: Entrada;                       // MIS-293: the way in for a person (published in funciones-motor.json); every features/*/feature.ts declares it (test/funciones-motor.test.ts)
  encendido?: Encendido;                   // what turns it on in a world (encendido.ts); every features/*/feature.ts declares it (test/encendido.test.ts)
  encendidoMotivo?: string;                // why, when it is not the list of functions
  ajustes?: AjusteDecl[];                  // N2: settings this feature offers in the menu, in its own group (page side only; read with view.ajuste)
  afecta?: Afecta;                         // which table of the simulation this feature's shared state feeds, besides its solid boxes (server side; not in the catalog)
};
export type Feature = Readonly<Required<Pick<FeatureDecl, "id" | "version" | "describe" | "level">> & Omit<FeatureDecl, "level"> & { issues: Issue[] }>;

export const ID = /^[a-z][a-z0-9-]{1,31}$/, NAME = /^[a-z][a-zA-Z0-9]{0,31}$/;

/** The fields of a verb, each with what it means (and its unit). Returns copies: a constant shared with the state or another
 * verb is not touched, so each verb says its own meaning. The page build cuts these words (tools/describe-diferido.mjs). */
export function explica<F extends Fields>(fields: F, textos: { [K in keyof F]: string }): F {
  const t = textos as Record<string, string | undefined>;
  return Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, t[k] ? { ...f, describe: t[k] } : f])) as F;
}

export const HOW = "(accessibility, docs/extender/lo-que-toda-funcion-declara.md)";
const holes = (t: string) => [...t.matchAll(/\{([a-zA-Z0-9]+)\}/g)].map((m) => m[1]);
function checkTemplate(t: unknown, max: number, names: string[], path: string, issues: Issue[], what: string): void {
  if (typeof t !== "string" || t.trim().length === 0 || t.length > max) { issues.push({ path, message: `${what}: 1-${max} characters ${HOW}` }); return; }
  for (const h of holes(t)) if (!names.includes(h)) issues.push({ path, message: `{${h}} is not a field here (fields: ${names.join(", ") || "none"})` });
}
function checkWhere(fields: Fields, at: unknown, who: unknown, path: string, issues: Issue[]): void {
  const num = (k: unknown) => typeof k === "string" && (fields[k]?.kind === "fixed" || fields[k]?.kind === "int");
  if (at !== undefined && !(Array.isArray(at) && at.length === 2 && at.every(num))) issues.push({ path: `${path}.at`, message: "at: [xField, zField], two numeric fields (metres) of this message" });
  if (who !== undefined && !(typeof who === "string" && fields[who]?.kind === "int")) issues.push({ path: `${path}.who`, message: "who: the name of an int field that holds an entity (the person it is about)" });
}
const okImportance = (i: unknown) => i === undefined || i === 0 || i === 1 || i === 2 || i === 3;
/** J4: an interactive thing names one of its feature's intents, the text field that gets the thing's key, a prompt and a reach. */
function checkInteract(decl: FeatureDecl, it: Interact, path: string, issues: Issue[]): void {
  const intent = decl.intents?.[String(it?.intent)];
  if (!intent) { issues.push({ path: `${path}.intent`, message: `'${String(it?.intent)}' is not an intent of this feature (the verb a person uses on the thing)` }); return; }
  if (intent.fields?.[it.key]?.kind !== "text") issues.push({ path: `${path}.key`, message: `the name of a text field of '${it.intent}' that receives the thing's key, e.g. key: "pnj"` });
  const sf = decl.state?.fields ?? {};
  checkTemplate(it.prompt, SPOKEN_MAX, ["key", ...Object.keys(sf)], `${path}.prompt`, issues, "what the page shows after «E:», e.g. \"hablar con {nombre}\"");
  const r = it.radius;
  if (typeof r === "number" ? !(r >= 0.5 && r <= INTERACT_RADIUS_MAX) : !(typeof r === "string" && (sf[r]?.kind === "fixed" || sf[r]?.kind === "int"))) issues.push({ path: `${path}.radius`, message: `metres between 0.5 and ${INTERACT_RADIUS_MAX}, or the name of a numeric state field` });
  if (!decl.state?.card?.at) issues.push({ path, message: "a thing used from close by needs its place: card.at: [xField, zField]" });
}

/** The check of a set of fields. index.ts keeps it (the row of limits.json for the text field points there) and hands it in. */
export type CheckFields = (fields: Fields, path: string, issues: Issue[]) => void;
/** `defineFeature` without its field rules (see CheckFields). */
export function definir(decl: FeatureDecl, checkFields: CheckFields): Feature {
  const issues: Issue[] = [];
  const id = String(decl.id ?? "");
  if (!ID.test(id)) issues.push({ path: "id", message: "lowercase id of 2-32 chars, e.g. 'gestos'" });
  if (!(Number.isInteger(decl.version) && decl.version >= 1)) issues.push({ path: `${id}.version`, message: "version must be an integer >= 1" });
  if (decl.api !== undefined && decl.api !== API_VERSION) issues.push({ path: `${id}.api`, message: `asks for piece API ${JSON.stringify(decl.api)}, this engine has ${API_VERSION}: ${Number(decl.api) > API_VERSION ? "update the engine" : `adapt the feature to API ${API_VERSION} and declare api: ${API_VERSION}`} (docs/COMPATIBILIDAD.md)` });
  if (!decl.describe) issues.push({ path: `${id}.describe`, message: "say in one line what it does (people and LLMs read it)" });
  for (const kind of ["intents", "events"] as const) {
    for (const [name, m] of Object.entries(decl[kind] ?? {})) {
      const p = `${id}.${kind}.${name}`;
      if (!NAME.test(name)) issues.push({ path: p, message: "message names: lowercase letter first, e.g. 'hacer'" });
      if (!m.describe) issues.push({ path: `${p}.describe`, message: "say in one line what it means" });
      checkFields(m.fields, `${p}.fields`, issues);
      if (kind === "intents") for (const [k, f] of Object.entries((m.fields ?? {}) as Fields)) {
        if (!f?.describe?.trim()) issues.push({ path: `${p}.fields.${k}.describe`, message: `say what '${k}' means and its unit: fields: explica({ ${k}: … }, { ${k}: "…" })` });
      }
      const mm = m as MessageDecl;
      if (mm.rate && !(mm.rate.perSecond > 0 && mm.rate.burst >= 1)) issues.push({ path: `${p}.rate`, message: "rate needs perSecond > 0 and burst >= 1" });
      if (kind === "intents") {
        if (typeof mm.spoken !== "string" || !mm.spoken.trim() || mm.spoken.length > SPOKEN_MAX) issues.push({ path: `${p}.spoken`, message: `say the verb as a person says it aloud, 1-${SPOKEN_MAX} characters, e.g. spoken: "saludar" ${HOW}` });
        checkCare(m as IntentDecl, (m.fields ?? {}) as Fields, p, issues);
      } else {
        const a = mm.announce;
        if (a === "silent") continue;
        if (!a || typeof a !== "object") { issues.push({ path: `${p}.announce`, message: `say what a person hears and reads: announce: { text: "Alguien saluda", sound: "suave" }, or announce: "silent" if nothing can be seen or heard ${HOW}` }); continue; }
        const names = Object.keys(m.fields ?? {});
        checkTemplate(a.text, ANNOUNCE_MAX, names, `${p}.announce.text`, issues, "the text a screen reader says");
        if (!SOUNDS.includes(a.sound)) issues.push({ path: `${p}.announce.sound`, message: `one of the engine's sounds: ${SOUNDS.join(", ")} (no notice without a sound)` });
        if (!okImportance(a.importance)) issues.push({ path: `${p}.announce.importance`, message: "0 ambient, 1 normal, 2 important, 3 safety" });
        checkWhere(m.fields ?? {}, a.at, a.who, `${p}.announce`, issues);
      }
    }
  }
  if (decl.store !== undefined && !decl.store?.describe) issues.push({ path: `${id}.store.describe`, message: "say in one line what is kept (people and agents read it)" });
  if (decl.store !== undefined) { const mal = malPersonas(decl.store?.personas); if (mal) issues.push({ path: `${id}.store.personas`, message: mal }); }
  if (decl.state?.persist !== undefined && typeof decl.state.persist !== "boolean") issues.push({ path: `${id}.state.persist`, message: "persist: true or false" });
  if (decl.state?.radius !== undefined && !(typeof decl.state.radius === "number" && decl.state.radius >= 8 && decl.state.radius <= 2000)) issues.push({ path: `${id}.state.radius`, message: "radius: metres between 8 and 2000 (who receives the things this feature puts in the world)" });
  if (decl.state) {
    checkFields(decl.state.fields, `${id}.state.fields`, issues);
    const c = decl.state.card, p = `${id}.state.card`;
    if (c !== undefined) {
      const names = ["key", ...Object.keys(decl.state.fields ?? {})];
      if (!ROLES.includes(c.role)) issues.push({ path: `${p}.role`, message: `what it is: ${ROLES.join(", ")}` });
      checkTemplate(c.name, CARD_NAME_MAX, names, `${p}.name`, issues, "its name, as said aloud");
      if (c.description !== undefined) checkTemplate(c.description, ANNOUNCE_MAX, names, `${p}.description`, issues, "a short description");
      if (c.en !== undefined) { if (c.en.description !== undefined) checkTemplate(c.en.description, ANNOUNCE_MAX, names, `${p}.en.description`, issues, "its description in English"); if (c.en.description === undefined) issues.push({ path: `${p}.en`, message: "en: { description } the English of the card's description" }); }
      if (!okImportance(c.importance)) issues.push({ path: `${p}.importance`, message: "0 ambient, 1 normal, 2 important, 3 safety" });
      if (c.sound !== undefined && !SOUNDS.includes(c.sound)) issues.push({ path: `${p}.sound`, message: `one of: ${SOUNDS.join(", ")}` });
      for (const v of c.actions ?? []) if (!decl.intents?.[v]) issues.push({ path: `${p}.actions`, message: `'${v}' is not an intent of this feature` });
      checkWhere(decl.state.fields ?? {}, c.at, undefined, p, issues);
      if (c.hiddenWhen !== undefined && decl.state.fields?.[c.hiddenWhen]?.kind !== "bool") issues.push({ path: `${p}.hiddenWhen`, message: "the name of a bool field of this state: while it is true the thing has no card and cannot be used" });
      if (c.interact !== undefined) checkInteract(decl, c.interact, `${p}.interact`, issues);
    }
  }
  if (decl.entrada !== undefined) {
    const e = decl.entrada as Partial<Entrada>;
    if (!e || !(ENTRADAS as readonly unknown[]).includes(e.via)) issues.push({ path: `${id}.entrada.via`, message: `one of ${ENTRADAS.join(", ")}: how a person reaches this feature` });
    else if (e.via === "ninguna" ? e.donde !== undefined : e.donde !== undefined && (typeof e.donde !== "string" || !e.donde.trim() || e.donde.length > ENTRADA_DONDE_MAX)) issues.push({ path: `${id}.entrada.donde`, message: `the menu, panel or file name (1-${ENTRADA_DONDE_MAX} characters); "ninguna" has none` });
  }
  issues.push(...validarEncendido(decl.encendido, decl.encendidoMotivo, id));
  if (decl.afecta !== undefined && !(AFECTA as readonly unknown[]).includes(decl.afecta)) issues.push({ path: `${id}.afecta`, message: `one of ${AFECTA.join(", ")}: the table of the simulation this state feeds (leave it out if none)` });
  else if (decl.afecta !== undefined && !decl.state) issues.push({ path: `${id}.afecta`, message: `declare the state that feeds the ${decl.afecta} table (state: { describe, fields }), or leave afecta out` });
  if (decl.ajustes !== undefined) issues.push(...validarAjustes(decl.ajustes, `${id}.ajustes`, id)); // N2: settings, each with its spoken name
  return Object.freeze({ ...decl, id, level: decl.level ?? "base", issues });
}
