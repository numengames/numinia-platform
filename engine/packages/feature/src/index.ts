// feature: the plug for game features (J7). A feature is one folder under features/: a declaration
// (pure data: intents, events, state), a server part and a client part. The engine never imports a
// feature; the composition roots in tools/layers.json "_composition" (server main.ts, cli describe.ts,
// apps/plaza/main.ts) pass them in as lists.
// Wire, additive, only when a server runs features: CATALOG (JSON, once per join), FEATURE (one intent
// or event, fields packed by their schema), STATE (one shared key set or deleted). Recipe: docs/EXTENDER.md.
// Accessibility (V1) is part of the declaration, not an extra: every verb has a spoken name, every event says
// what a person hears and reads (or that it is silent), and whatever a feature puts in the world carries a
// card (role, name, description, importance). Screen readers, the engine's voice and AI agents read the same.
// This file is the door: the contract and both runtimes live in declaracion, catalogo, servidor-api, servidor and cliente.
import type { Issue } from "../../core/src/index.ts";
import type { Field } from "../../schema/src/index.ts";
import type { Fields } from "../../net/src/index.ts";
import { definir, NAME } from "./declaracion.ts";
import type { Feature, FeatureDecl } from "./declaracion.ts";

function checkFields(fields: Fields, path: string, issues: Issue[]): void {
  if (typeof fields !== "object" || fields === null) { issues.push({ path, message: "fields must be an object (field name -> Field)" }); return; }
  for (const [k, f] of Object.entries(fields)) {
    const p = `${path}.${k}`;
    if (!NAME.test(k)) issues.push({ path: p, message: "field names: lowercase letter first, letters and digits, e.g. 'gesto'" });
    if (f.kind === "int" && !(Number.isInteger(f.min) && Number.isInteger(f.max) && f.min <= f.max)) issues.push({ path: p, message: "int needs integer min <= max" });
    else if (f.kind === "fixed" && !(f.step > 0 && f.min < f.max)) issues.push({ path: p, message: "fixed needs min < max and step > 0" });
    else if (f.kind === "enum" && !(Array.isArray(f.values) && f.values.length >= 1 && f.values.length <= 256 && new Set(f.values).size === f.values.length)) issues.push({ path: p, message: "enum needs 1-256 different words in values" });
    else if (f.kind === "text" && !(Number.isInteger(f.maxBytes) && f.maxBytes >= 1 && f.maxBytes <= 512)) issues.push({ path: p, message: "text needs maxBytes between 1 and 512" });
    else if (!["int", "fixed", "bool", "enum", "text"].includes((f as Field).kind)) issues.push({ path: p, message: "kind must be int, fixed, bool, enum or text" });
  }
}

/** Declare a feature. Never throws: problems are listed in `issues` and the runtime skips that feature. */
export function defineFeature(decl: FeatureDecl): Feature {
  return definir(decl, checkFields);
}

export { ENCENDIDOS, ENCENDIDO_MOTIVO_MAX } from "./encendido.ts";
export type { Encendido } from "./encendido.ts";
export type { AjusteDecl } from "./ajustes.ts"; // N2: the settings a feature declares (format and validation: ajustes.ts)
export type { IntentCare } from "./intent-care.ts";
export { API_PIEZAS, API_VERSION } from "./api-piezas.ts";
export { quitarFirmas } from "./personas.ts";
export type { DatosPersona, Personas } from "./personas.ts";
export type { Nivel, MiembroApi } from "./api-piezas.ts";

export type { Fields } from "../../net/src/index.ts";
export type { Level, Rate, Entrada, Role, Sound, Importance, Announce, Card, Interact, IntentDecl, EventDecl, MessageDecl, Afecta, FeatureDecl, Feature } from "./declaracion.ts";
export {
  ENTRADAS, ENTRADA_DONDE_MAX, ROLES, SOUNDS, INTERACT_RADIUS_MAX, INTERACT_SLACK_M, ALCANCE_ALTURA_M, alAlcanceEnAltura,
  SPOKEN_MAX, ANNOUNCE_MAX, CARD_NAME_MAX, AFECTA, explica,
} from "./declaracion.ts";
export {
  DEFAULT_RATE, STORE_VALUE_MAX, STORE_KEYS_MAX, STATE_RADIUS_M, STATE_REFRESH_TICKS, FORGET_FACTOR, NEAR_RADIUS_M,
  QUEUE_PER_PLAYER, STATE_KEY_BYTES, RESERVED_PATHS, RAYO_RATE, RAYO_MAX_M,
} from "./topes.ts";
export { transformarPuntos } from "./puntos.ts";
export type { CatalogEntry, CatalogFeature, Catalog } from "./catalogo.ts";
export { buildCatalog, encodeCatalog, decodeCatalog, encodeFeatureMessage, featureIndex, decodeFeatureMessage, encodeState, decodeState } from "./catalogo.ts";
export type {
  Saved, StorageOp, FeatureStorage, ServerHost, VozBurbujas, RayHit, Impulso, Mando, Trepa, Lanzamiento, Vuelta, Teletransporte, Orden,
  BienFirmable, ReciboLeido, Scope, HttpRequest, HttpReply, Msg, Paso, Atadura, ServerApi, WorldData, WorldPart, ServerPart, AdventureCheck,
} from "./servidor-api.ts";
export { LISTEN_DEPTH, serverPart } from "./servidor-api.ts";
export { NearIndex } from "./cercania.ts";
export { fusionar, adoptarClaves } from "./fusionar.ts";
export type { CosteGancho } from "./servidor.ts";
export { cajaSolida, ServerRuntime } from "./servidor.ts";
export type {
  HiloCable, ViewHooks, TamanoSacudida, FuerzaGolpe, EfectosVista, MovimientoVista, FiguraVista, PlacedObject, Vida,
  Announcement, CardView, Reachable, Action, ClientApi, ClientPart, ClientHost,
} from "./cliente.ts";
export { NO_VIEW, fillTemplate, DESCRIPCION_ACCION_MAX, clientPart, ClientRuntime } from "./cliente.ts";

export type { PuenteNormas, EnlaceFunciones, ParteConEnlace, EstadoFuncion, CambioFuncion } from "./enlace-funciones.ts"; // funciones/f1
export { conEnlace } from "./enlace-funciones.ts";
export type { AjustesMundo, AjustesMundoVivo, CambioAjustes, Compartir, EnlaceFicha, ParteConFicha } from "./enlace-ficha.ts"; // ficha-mundo (H7)
export { conFicha, compartirDe, AJUSTES_ESTADO } from "./enlace-ficha.ts";
export type { DisparoApp, EnlaceApps, ParteConApps, QuienApp, SucesoApp, VerboApp } from "./enlace-apps.ts"; // the scripts of the apps, on the cable (A10-M1)
export { conApps, motivoSuceso, motivoVerbo, SALTOS_APP_MAX, SENAL_APP_RE, senalDeApp, SUCESOS_APP, VERBOS_APP } from "./enlace-apps.ts";
