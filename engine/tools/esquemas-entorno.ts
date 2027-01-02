// A07-M3: writes the public JSON Schemas of the files of entorno/ that had none. The keys come from the registry the engine
// itself checks against (features/formatos.ts); this file only adds, per format, the TYPES and required keys the reader complains
// about (test/esquemas-publicos.test.ts breaks each of them and asks the reader) and, in words, what a schema cannot say.
//   node tools/esquemas-entorno.ts          rewrites schemas/*.schema.json of these formats
// entorno@1, naturaleza@1 and espacio-base@1 are written by hand (they copy their ranges) and are not touched.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { FORMATOS } from "../features/formatos.ts";
import type { Claves } from "../features/formatos.ts";
import { FUNCIONES } from "../features/funciones/feature.ts";

export const A_MANO: readonly string[] = ["entorno.json", "naturaleza.json", "espacio-base.json"];

/** `path:type` words. Types: s n b a o (string number boolean array object); «?» = null passes too; «!» = required. «[]» = each entry. */
type Ficha = { que: string; reglas: string; tipos: string };
const SITIOS = (lista: string, extra = "") => `${lista}:a ${lista}[]:o ${lista}[].x:n! ${lista}[].z:n! ${extra}`;

export const FICHAS: Record<string, Ficha> = {
  // Empty `tipos`: the reader says nothing about a wrong root, so the schema does not judge it either.
  "altavoces.json": { que: "the music speakers of the world", reglas: "x and z within ±2000, y −100 to 500, radio 2 to 60, volumen 0 to 1; `pista` names a music file of the world; ids are unique.", tipos: `:o? activa:b ${SITIOS("altavoces", "altavoces[].id:s altavoces[].pista:s! altavoces[].y:n altavoces[].radio:n altavoces[].bucle:b altavoces[].volumen:n altavoces[].sonando:b")}` },
  "ancestros.json": { que: "the holograms and walls of the Hall of Ancestors", reglas: "a hologram needs a usable `id` and its place; a list that is missing keeps the house's half of the hall.", tipos: `:o hologramas:a hologramas[]:o hologramas[].x:n! hologramas[].z:n! hologramas[].y:n? muros:a` },
  "asientos.json": { que: "the seats of the world", reglas: "coordinates in metres within the reader's range; ids are unique.", tipos: `:o? activa:b ${SITIOS("sitios")}` },
  "aspectos.json": { que: "wardrobes and zones that change how a person looks", reglas: "every look named must be an avatar of this world (house or entorno/avatares.json) and be in `aspectos`; radio 0.5 to 12, segundos 0 to 3600, y −100 to 500.", tipos: `:o? activa:b aspectos:a aspectos[]:o aspectos[].id:s! ${SITIOS("armarios", "armarios[].y:n armarios[].radio:n")} ${SITIOS("zonas", "zonas[].y:n zonas[].radio:n zonas[].aspecto:s! zonas[].segundos:n")}` },
  "avatares.json": { que: "the world's own avatars", reglas: "`schema` is expected; at most 8 entries; ids and files are not repeated; `sha256` names a VRM of this world whose own licence matches `licencia` (CC0 or CC-BY, which needs `credito`); length limits are in bytes.", tipos: `:o avatares:a! avatares[]:o avatares[].id:s! avatares[].nombre:s! avatares[].sha256:s! avatares[].licencia:s! avatares[].credito:s` },
  "baculos.json": { que: "the Director's staffs and their pedestals", reglas: "cantidad is a whole number from 1 to 5; coordinates in metres.", tipos: `:o? activa:b cantidad:n sitios:a sitios[]:o sitios[].x:! sitios[].z:!` },
  "burbujas.json": { que: "the voice bubbles", reglas: "radio 0.5 to 50; modo is «aislada» or «abierta»; ids are unique.", tipos: `:o? activa:b ${SITIOS("burbujas", "burbujas[].radio:n burbujas[].modo:s")}` },
  "capsulas.json": { que: "the box of throwable capsules", reglas: "porPersona is a whole number from 1 to 3.", tipos: `:o? activa:b porPersona:n` },
  "claves.json": { que: "questions with a written answer, answers kept as salted hashes", reglas: "`id` is 1 to 16 of a-z, 0-9 and dash, unique; `pregunta` is { es, en } with at least one; `hash` holds 1 to 16 «s1$…» hashes (tools/clave-hash.mjs).", tipos: `:o? claves:a claves[]:o claves[].id:! claves[].pregunta:o! claves[].hash:a! claves[].hash[]:s` },
  "contadores.json": { que: "timers and counters", reglas: "`id` is 1 to 16 of a-z, 0-9 and dash; tipo cuenta_atras|contador|reloj decides which of `segundos` / `inicio` and `tope` it needs; segundos 1 to 86400; radio 1 to 16; donde panel|cartel|ambos; manda todos|dirige.", tipos: `:o? contadores:a ${SITIOS("contadores", "contadores[].id:! contadores[].nombre:! contadores[].tipo:s! contadores[].segundos:n contadores[].donde:s contadores[].manda:s contadores[].radio:n contadores[].inicio:n contadores[].tope:n")}` },
  "dados.json": { que: "dice towers", reglas: "a tower needs a usable id; `dados` is a dice expression the engine knows.", tipos: `:o activa:b torres:a! torres[]:o torres[].x:n! torres[].y:n? torres[].z:n! torres[].dados:s?` },
  "canasta.json": { que: "basketball hoops", reglas: "`sitios` lists the hoops of the world (no file = no hoops); ids are 1 to 16 of a-z, 0-9 and dash, unique.", tipos: `:o sitios:a! sitios[]:o sitios[].id:s sitios[].x:n! sitios[].y:n? sitios[].z:n! sitios[].radio:n?` },
  "dardos.json": { que: "dartboards", reglas: "`sitios` replaces the house board; ids are text and unique.", tipos: `:o sitios:a! sitios[]:o sitios[].id:s sitios[].x:n! sitios[].y:n? sitios[].z:n! sitios[].radio:n?` },
  "derribado.json": { que: "falling without dying", reglas: "reaparicion within ±2000 m; tiempoS 5 to 120.", tipos: `:o? activa:b reaparicion:o reaparicion.x:n! reaparicion.y:n reaparicion.z:n! muerteSegura:b tiempoS:n` },
  "disparadores.json": { que: "cables: a zone, button or signal that makes things happen", reglas: "`tipo` zona|boton|senal decides what else it needs (x and z, or `senal`); at least one receptor, each with a known `accion` and that action's own fields; a wrong line is left out.", tipos: `:o disparadores:a! disparadores[]:o disparadores[].tipo:s! disparadores[].receptores:a! disparadores[].receptores[]:o disparadores[].bloqueada:b disparadores[].activa:b` },
  "elementos.json": { que: "placed elements (water, fire, smoke, lights…)", reglas: "a file that is not an object is silently ignored by the engine (so the schema does not refuse it either); `tipo` must be one the engine knows; x and z are numbers; sizes have the reader's ranges.", tipos: `elementos:a elementos[]:o elementos[].tipo:s! elementos[].x:! elementos[].z:!` },
  "espacios.json": { que: "private spaces and what may be built in them", reglas: "`id` is 1 to 16 of a-z, 0-9 and dash; radio 2 to 60; tope 0 to the limit of limits.json.", tipos: `:o? activa:b ${SITIOS("espacios", "espacios[].id:! espacios[].radio:n espacios[].tope:n")}` },
  "espejo.json": { que: "the mirror of things that live outside the world", reglas: "a wrong file is not used at all; zone ids named by `guia` must exist; ranges: centro ±2000, ancho/fondo 1 to 200, alto 1 to 40; puerto 1024 to 65535; fuente.tipo only «enlace-local»; known zone types and verbs only.", tipos: `:o activa:b funciones:o fuente:o fuente.tipo:s fuente.puerto:n zonas:a! zonas[]:o zonas[].id:s! zonas[].nombre:s! zonas[].centro:o! zonas[].centro.x:n! zonas[].centro.z:n! zonas[].ancho:n! zonas[].fondo:n! zonas[].alto:n! zonas[].tipos:a! zonas[].tipos[]:s zonas[].cartel:s acciones:o documentos:o documentos.origenes:a documentos.origenes[]:s guia:o guia.frases:o guia.recorrido:a guia.recorrido[]:s ${["salud", "cron", "sesiones", "chat", "perfiles", "uso", "documentos", "habilidades", "kanban", "proyectos", "guia"].map((f) => `funciones.${f}:b`).join(" ")}` },
  "fauna.json": { que: "the world's own animals", reglas: "a wrong file is not used at all (the house table stays). id short lowercase; grupo mariposa|luciernaga|pajaro; rareza comun|rara|epica|legendaria; peso >0 to 1000000; colours «#rrggbb»; luz, zonas and hora from closed lists; tamano 0.01 to 3; vuelo.altura [min, max] 0 to 60; velocidad ≤30; radio ≤60; bandada [min, max] whole numbers.", tipos: `:o especies:a! especies[]:o ${["id:s", "nombre:s", "grupo:s", "rareza:s", "peso:n", "colores:o", "luz:s", "zonas:a", "hora:s", "tamano:n", "vuelo:o"].map((x) => `especies[].${x}!`).join(" ")} especies[].colores.cuerpo:s! especies[].colores.ala:s! especies[].colores.luz:s! especies[].colores.circuito:s! especies[].zonas[]:s especies[].vuelo.altura:a! especies[].vuelo.velocidad:n! especies[].vuelo.radio:n! especies[].bandada:a especies[].bandada[]:n` },
  "funciones.json": { que: "the world's feature switches", reglas: "one boolean per function of the Features window.", tipos: `:o ${FUNCIONES.map((f) => `${f}:b`).join(" ")}` },
  "interacciones.json": { que: "doors, buttons and things to pick up", reglas: "a line needs its place; `modelo` is the sha256 of a .glb of this world; manos: 2 = two hands.", tipos: `:o ${SITIOS("puertas").replace(/:n!/g, ":!")} ${SITIOS("botones").replace(/:n!/g, ":!")} ${SITIOS("cosas", "cosas[].modelo:s").replace(/:n!/g, ":!")}` },
  "interfaz.json": { que: "where the owner fixed the screens (written by the engine)", reglas: "ids are lowercase letters, digits, «.», «_» or «-»; each entry's values have the reader's ranges.", tipos: `:o marcos:o ocultos:a ocultos[]:s paneles:o vr:o` },
  "jetpacks.json": { que: "backpacks that let you fly", reglas: "coordinates in metres within the reader's range.", tipos: `:o? activa:b ${SITIOS("sitios")}` },
  "camaras.json": { que: "fixed virtual cameras and their screens", reglas: "a list of up to 4 cameras, each with a name, two different points and 1 to 8 screens.", tipos: `` },
  "conjuntos.json": { que: "media sets installed once with the world", reglas: "a list of up to 32 sets; each has an id and 1 to 64 pieces whose resources are local. Optional `reglas` and `listas` follow mandos-video@1 and listas-video@1, but each `id` is a piece of the same set: a local video source with a mirror in it.", tipos: `` },
  "experimentos.json": { que: "reversible groups of things", reglas: "a list of up to 16 groups; the four commands are different trigger ids.", tipos: `` },
  "leyes.json": { que: "gravity, pace, light, solar clock and ground texture scale of the world and its zones", reglas: "gravedad 1 to 50, ritmo 0.25 to 2, hora 0 to 24, ciclo 0 to 1440 minutes, exposicion 0.05 to 8, ambiente 0 to 10, sueloEscala 0.1 to 20, at most 8 zones.", tipos: `` },
  "listas-video.json": { que: "synchronised playlists of local videos", reglas: "a list of up to 16 playlists of 1 to 32 local MP4 or WebM tracks, duration in milliseconds.", tipos: `` },
  "logros.json": { que: "session achievements", reglas: "a list of up to 64 entries with a unique id, a server action and both languages.", tipos: `` },
  "mandos-video.json": { que: "rules that drive video from cables and quests", reglas: "a list of up to 64 rules; one wrong rule disables the file.", tipos: `` },
  "lecturas.json": { que: "paged readings (a book, a lectern)", reglas: "`id` is 1 to 16 of a-z, 0-9 and dash; `titulo` and `texto` are text or { es, en }, titulo ≤80 bytes; 1 to 12 pages.", tipos: `:o? activa:b ${SITIOS("lecturas", "lecturas[].id:! lecturas[].titulo:! lecturas[].paginas:a! lecturas[].paginas[]:o")}` },
  "lucha.json": { que: "the world's creatures", reglas: "`especie` must be in the bestiary; a line needs a usable id and its place.", tipos: `:o criaturas:a! criaturas[]:o criaturas[].especie:s criaturas[].x:n! criaturas[].y:n? criaturas[].z:n!` },
  "movedores.json": { que: "things the server moves (platform, sliding door, lift)", reglas: "`id` is 1 to 16 of a-z, 0-9 and dash; tipo vaiven|interruptor|paso; duracion 0.2 to 120; espera 0 to 600; `modelo` is a GLB hash of this world. `plataforma` true (default false) = a rideable box with its top at y; vaiven or interruptor only, no rotation, up to 4 m/s.", tipos: `:o? movedores:a movedores[]:o movedores[].id:! movedores[].nombre:! movedores[].modelo:! movedores[].tipo:s! ${["ax", "ay", "az", "bx", "by", "bz"].map((k) => `movedores[].${k}:n`).join(" ")} movedores[].duracion:n movedores[].espera:n movedores[].plataforma:b` },
  "pesca.json": { que: "fishing spots and, optionally, the world's own fish", reglas: "`peces`, when present, replaces the house table and is read strictly; `sitios` ids are text.", tipos: `:o sitios:a sitios[]:o sitios[].id:s sitios[].x:n! sitios[].y:n? sitios[].z:n! sitios[].radio:n? ar:b` },
  "sonido-cues.json": { que: "the table event → sound of the world", reglas: "`evento` is «feature.event»; `sonido` is a sound id of the house or of entorno/sonidos.json; a cue without `evento` waits and says why in `pendiente`; a wrong line is left out.", tipos: `:o? cues:a cues[]:o cues[].id:! cues[].sonido:!` },
  "sonidos.json": { que: "the world's own sounds", reglas: "only CC0-1.0 with autor and fuente; the file is datos/activos/<sha256>.opus, at most 450 kB; every sound has its `texto`; an id of the house is not replaced; a wrong line is left out.", tipos: `sonidos:a sonidos[]:o sonidos[].id:! sonidos[].bus:! sonidos[].prioridad:n! sonidos[].cooldown_ms:n! sonidos[].texto:! sonidos[].procedencia:o! sonidos[].procedencia.licencia:! sonidos[].procedencia.autor:! sonidos[].procedencia.fuente:! sonidos[].sha256:! sonidos[].bytes:n!` },
  "sucesos.json": { que: "the world's events", reglas: "`id` is 1 to 16 of a-z, 0-9 and dash; `siguiente` names events of this file; anuncio and recompensa.texto 1 to 120 bytes; duracion 1 to 3600; radio 2 to 60.", tipos: `:o? activa:b ${SITIOS("sucesos", "sucesos[].id:s! sucesos[].nombre:! sucesos[].radio:n sucesos[].anuncio:! sucesos[].aviso:n sucesos[].duracion:n! sucesos[].ayuda:n sucesos[].ayudaMax:n sucesos[].recompensa:o! sucesos[].recompensa.texto:! sucesos[].recompensa.cuanto:n sucesos[].siguiente:a sucesos[].siguiente[]:o")}` },
  "trampolines.json": { que: "jump pads", reglas: "x and z within ±2000, radio 0.5 to 6, altura 1 to 25 (0 only with empuje), empuje 0 to 20; a push needs a direction (dx, dz) other than 0,0.", tipos: `:o? activa:b ${SITIOS("plataformas", "plataformas[].y:n plataformas[].radio:n plataformas[].altura:n plataformas[].losa:b plataformas[].empuje:n plataformas[].dx:n")}` },
  "trepar.json": { que: "climbing", reglas: "only the switch.", tipos: `:o? activa:b` },
  "videos.json": { que: "video screens", reglas: "`id` is 1 to 16 of a-z, 0-9 and dash; `titulo` is text or { es, en } ≤60 bytes; proveedor local|youtube|twitch|enlace and `ref` follows it (a host of `hosts` for enlace); ranges for x, y, z, ry, ancho, alto, alcance_m.", tipos: `:o? activa:b hosts:a hosts[]:s ${SITIOS("pantallas", "pantallas[].id:! pantallas[].titulo:! pantallas[].proveedor:s! pantallas[].ref:s! pantallas[].y:n pantallas[].ry:n pantallas[].ancho:n pantallas[].alto:n pantallas[].alcance_m:n")}` },
  "misiones.json": { que: "how quests are taken", reglas: "todas_al_entrar = every quest is in the book on entry, without talking to anybody; recomendada = id of the quest this world suggests starting with (optional, never imposed).", tipos: `:o? todas_al_entrar:b recomendada:s` },
  "voltereta.json": { que: "the roll", reglas: "only the switch.", tipos: `:o? activa:b` },
  "voz-ia.json": { que: "the AIs' spoken voice", reglas: "only the switch.", tipos: `:o? activa:b` },
  "web.json": { que: "the sites the world's screens may show, and its screens", reglas: "every `url` is https and of a site in `dominios`; `id` 1 to 16 of a-z, 0-9 and dash; titulo 1 to 60 bytes; limits on how many sites and screens.", tipos: `:o? activa:b dominios:a dominios[]:s ${SITIOS("pantallas", "pantallas[].id:! pantallas[].url:s! pantallas[].titulo:!")}` },
};

export type Nodo = Record<string, any>;
const TIPOS: Record<string, string> = { s: "string", n: "number", b: "boolean", a: "array", o: "object" };
const NOTAS: Record<string, string> = { $schema: "For editors.", notas: "Free notes; the engine ignores them.", nota: "Free notes; the engine ignores them.", _doc: "Free notes; the engine ignores them." };

/** The registry's keys as schema: no other key at this level (the engine says it), lists and objects alike. */
function deClaves(claves: Claves, nodo: Nodo): void {
  if (claves === true) return;
  const cerrar = (n: Nodo) => {
    n.additionalProperties = false;
    n.properties ??= {};
    for (const k of ["schema", ...Object.keys(NOTAS)]) n.properties[k] ??= true;
    for (const [k, dentro] of Object.entries(claves)) {
      if (n.properties[k] === undefined || (n.properties[k] === true && dentro !== true)) n.properties[k] = dentro === true ? true : {};
      if (dentro !== true) deClaves(dentro, n.properties[k]);
    }
  };
  if (nodo.type !== "array") cerrar(nodo);
  if (nodo.type === "array" || nodo.type === undefined) cerrar(nodo.items ??= {});
}

export function esquemaDe(fichero: string): Nodo {
  const formato = FORMATOS.get(fichero), ficha = FICHAS[fichero];
  if (!formato || !ficha) throw new Error(`${fichero} has no schema: add its entry to FICHAS in tools/esquemas-entorno.ts (and, if the registry lacks it, to features/formatos.ts), then run node tools/esquemas-entorno.ts`);
  const id = formato.esquema.replace("numinia-engine/", "");
  const raiz: Nodo = {};
  for (const palabra of ficha.tipos.split(" ").filter(Boolean)) {
    const [ruta, marca] = [palabra.slice(0, palabra.lastIndexOf(":")), palabra.slice(palabra.lastIndexOf(":") + 1)];
    let nodo = raiz, padre = raiz, clave = "";
    for (const parte of ruta ? ruta.split(".") : []) {
      clave = parte.replace("[]", "");
      padre = nodo;
      nodo = (nodo.properties ??= {})[clave] ??= {};
      if (parte.endsWith("[]")) nodo = nodo.items ??= {};
    }
    const tipo = TIPOS[marca[0]];
    if (tipo) nodo.type = marca.includes("?") ? [tipo, "null"] : tipo;
    if (marca.includes("!")) (padre.required ??= []).push(clave);
  }
  // a root that may be null is still an object for the keys below it
  const anulable = Array.isArray(raiz.type);
  if (anulable) raiz.type = "object";
  deClaves(formato.claves, raiz);
  if (anulable) raiz.type = ["object", "null"];
  if (!raiz.type) delete raiz.items; // no root type: a root that is not an object is not judged
  const properties: Nodo = { ...raiz.properties, schema: { const: formato.esquema, description: "The format tag." } };
  for (const [k, texto] of Object.entries(NOTAS)) properties[k] = { description: texto };
  for (const [k, p] of Object.entries<any>(properties)) {
    if (p === true) properties[k] = { description: `\`${k}\` (read by the engine; its rules are in the description above).` };
    else p.description ??= `\`${k}\`${p.type ? ` (${[p.type].flat().join(" or ")})` : ""}.`;
  }
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: `urn:numinia:schema:${id}`,
    title: `${id} — ${ficha.que}`,
    description: `<world>/entorno/${fichero}, written \`"schema": "${formato.esquema}"\`. Generated by tools/esquemas-entorno.ts from the engine's registry of formats (features/formatos.ts). It checks the keys, the basic types and what is always required; passing is necessary, not enough. Only the reader says (run \`npx numinia check <world folder>\`): ${ficha.reglas}`,
    ...(raiz.type ? { type: raiz.type } : {}),
    ...(raiz.required ? { required: raiz.required } : {}),
    additionalProperties: false,
    properties,
  };
}

export const nombreDe = (fichero: string): string => `${FORMATOS.get(fichero)!.esquema.replace("numinia-engine/", "")}.schema.json`;
export const textoDe = (fichero: string): string => `${JSON.stringify(esquemaDe(fichero), null, 1)}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const carpeta = fileURLToPath(new URL("../schemas", import.meta.url));
  for (const fichero of FORMATOS.keys()) if (!A_MANO.includes(fichero)) writeFileSync(join(carpeta, nombreDe(fichero)), textoDe(fichero));
}
