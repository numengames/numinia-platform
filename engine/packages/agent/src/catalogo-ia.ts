// catalogo-ia (A07-M5): the world's whole catalog for an outside AI, as the two generic MCP tools need it: `verbos` lists every intent the server
// declares (fields, limits, what each one means) and `hacer` sends one. Pure: no connection, no `node:` (the bridge is bundled for any runtime).
// Nothing here gives a permission: the server decides each intent, as it does for a person. What this file adds is care on the way out: a wrong
// field never leaves, a verb with its own careful tool is sent there, and one that cannot be taken back asks first, as each verb declares.
import { T, tr } from "./fuente.ts";
import { catalogoLeido, type Traducida } from "./textos.ts";
import { conCuidado } from "./cuidado-antiguo.ts";
import { quisisteDecir } from "../../core/src/index.ts";
import { fillTemplate } from "../../feature/src/index.ts";
import type { Catalog, CatalogEntry, CatalogFeature, Msg } from "../../feature/src/index.ts";
import { utf8Bytes } from "../../schema/src/index.ts";
import type { Field } from "../../schema/src/index.ts";
import { limpia, material } from "./percepcion.ts";

const DETALLE_MAX = 8;       // verbs shown whole when only a text was given
const plano = (t: string): string => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const id = (t: string): string => limpia(t, 40);
const nombre = (e: Pick<CatalogEntry, "feature" | "name">): string => `${e.feature}.${e.name}`;
const conVerbos = (c: Catalog): CatalogFeature[] => c.features.filter((f) => f.intents.length > 0);

/** What a field takes, in words: its kind and its limits. */
export function espera(f: Field): string {
  if (f.kind === "bool") return "true o false";
  if (f.kind === "enum") return T`one of: ${f.values.map((v) => limpia(v, 60)).join(" | ")}`;
  if (f.kind === "text") return T`text of up to ${f.maxBytes} bytes`;
  return T`${f.kind === "int" ? "entero" : T("number")} from ${f.min} to ${f.max}`;
}

/** The names that look like `q`: a typo of one, or one that contains it (or is contained in it). */
function parecidos(q: string, nombres: readonly string[], max = 5): string[] {
  const p = plano(q).trim();
  if (!p) return [];
  const typo = nombres.filter((n) => quisisteDecir(p, [n]) !== "");
  return [...new Set([...nombres.filter((n) => plano(n) === p), ...typo, ...nombres.filter((n) => plano(n).length > 2 && p.length > 2 && (plano(n).includes(p) || p.includes(plano(n))))])].slice(0, max);
}
/** Words a verb declared, in the bridge's language. They arrive with the world's catalog: one line, capped, no fence. */
export const declarado = (t: string): string => limpia(tr(String(t)), 200);
const lista = (ns: readonly string[]): string => ns.map((n) => `«${id(n)}»`).join(", ");

/** The piece, or why there is none (with the ones that look like it). */
export function buscarPieza(c: Catalog, pieza: string): CatalogFeature | string {
  const con = conVerbos(c), f = con.find((x) => x.id === pieza);
  if (f) return f;
  const p = parecidos(pieza, con.map((x) => x.id)), v = con.flatMap((x) => x.intents).filter((e) => e.name === pieza).map(nombre);
  return T`There is no piece «${id(pieza)}» with verbs in this world.${p.length ? T` Similar: ${lista(p)}.` : ""}${v.length ? T` There are verbs with that name: ${lista(v.slice(0, 5))}.` : ""} «verbos» with nothing lists them all.`;
}
/** The verb of a piece, or why there is none (with the ones that look like it, else the ones the piece has). */
export function buscarVerbo(c: Catalog, pieza: string, verbo: string): CatalogEntry | string {
  const f = buscarPieza(c, pieza);
  if (typeof f === "string") return f;
  const e = f.intents.find((x) => x.name === verbo);
  if (e) return e;
  const p = parecidos(verbo, f.intents.map((x) => x.name)), fuera = conVerbos(c).flatMap((x) => x.intents).filter((x) => x.name === verbo).map(nombre).slice(0, 5);
  return T`«${id(pieza)}» has no verb «${id(verbo)}».${p.length ? T` Similar ones: ${lista(p)}.` : ` Tiene: ${lista(f.intents.map((x) => x.name))}.`}${fuera.length ? T` In other pieces: ${lista(fuera)}.` : ""}`;
}

/** The fields as they will travel, or every problem found (which field, what it takes). Unknown fields and missing ones are problems: nothing is filled
 * in silence. `actual`: for a verb that replaces a whole entry, the entry as it is now. `defecto`/`conservados`: what the caller did not say and how it was filled. */
export function revisarCampos(e: CatalogEntry, campos: Msg, actual?: Msg): { ok: true; msg: Msg; defecto: string[]; conservados: string[] } | { ok: false; problemas: string[] } {
  const problemas: string[] = [], msg: Msg = {}, defecto: string[] = [], conservados: string[] = [], nombres = Object.keys(e.fields), fijo = e.wholeEntry?.fixed;
  for (const k of Object.keys(campos)) if (!Object.hasOwn(e.fields, k)) problemas.push(T`«${id(k)}» is not a field of this verb${quisisteDecir(k, nombres)} (${nombres.length ? `son: ${nombres.map(id).join(", ").slice(0, 200)}` : T("it takes none")})`);
  for (const [k, f] of Object.entries(e.fields)) {
    let v: unknown = Object.hasOwn(campos, k) ? campos[k] : undefined;
    if (v === undefined || v === null) {
      if (fijo && Object.hasOwn(fijo, k)) v = fijo[k];
      else if (actual && Object.hasOwn(actual, k)) { v = actual[k]; conservados.push(k); }
      else if (f.default !== undefined) { v = f.default; defecto.push(`${id(k)} = ${limpia(JSON.stringify(v), 40)}`); }
      else { problemas.push(T`«${id(k)}» is missing: ${espera(f)}`); continue; }
    }
    const bien = f.kind === "bool" ? typeof v === "boolean" : f.kind === "enum" ? typeof v === "string" && f.values.includes(v) : f.kind === "text" ? typeof v === "string" && utf8Bytes(v) <= f.maxBytes
      : typeof v === "number" && Number.isFinite(v) && v >= f.min && v <= f.max && (f.kind !== "int" || Number.isInteger(v));
    if (!bien) { const dicho = JSON.stringify(v) ?? "nada"; problemas.push(T`«${id(k)}» has to be ${espera(f).slice(0, 160)}; you gave me ${limpia(dicho.length > 40 ? `${dicho.slice(0, 37)}…` : dicho, 40)}${f.kind === "enum" ? quisisteDecir(v, f.values) : ""}`); }
    else msg[k] = v as Msg[string];
  }
  return problemas.length ? { ok: false, problemas } : { ok: true, msg, defecto, conservados };
}

/** One verb, whole: what it does, how often it can be asked, its fields, and which care this door takes with it. */
function detalle(e: CatalogEntry): string[] {
  const r = e.reserved, p = e.peopleOnly;
  const cuidado = r?.tool ? T` · NOT HERE: use your tool «${limpia(r.tool, 40)}»` : r ? T` · NOT FOR YOU: ${declarado(r.why!)}`
    : e.confirm ? T(" · may ask for «confirmar»: true")
    : p ? T` · «${id(p.field)}»: «${limpia(p.value, 60)}» NOT FOR YOU: ${declarado(p.why)}` : "";
  return [
    `- ${id(e.feature)}.${id(e.name)}${e.spoken ? ` («${limpia(e.spoken, 80)}»)` : ""}${cuidado}: ${limpia(e.describe, 1200)}${e.rate ? ` [como mucho ${e.rate.perSecond} por segundo, ${e.rate.burst} seguidas]` : ""}`,
    ...(e.wholeEntry ? [T("    (changes the whole entry: what you do not say stays as it is)")] : []),
    ...Object.entries(e.fields).map(([k, f]) => `    · ${id(k)}: ${espera(f)}${f.default !== undefined ? ` (por defecto ${limpia(JSON.stringify(f.default), 80)})` : " (obligatorio)"}${f.describe ? ` — ${limpia(f.describe, 300)}` : ""}`),
  ];
}

/** `verbos`: with no filter, only the index by pieces; with a piece, every verb of it whole; with a text, the ones that say it. `permisos`: what the world
 * told this AI it may do, piece by piece (its event `permiso`); where it said nothing, the answer says so instead of guessing. */
export function listarVerbos(c: Catalog, o: { pieza?: CatalogFeature; texto?: string; permisos: ReadonlyMap<string, Msg>; construir: boolean; interruptores?: ReadonlyMap<string, Msg> }): string {
  c = conCuidado(catalogoLeido(c)); // A07-M8A: an English world's pieces are read in English
  if (o.pieza) o = { ...o, pieza: c.features.find((f) => f.id === o.pieza!.id) ?? o.pieza };
  // a piece the world switched off (`funciones` state) refuses its verbs: they are not listed, only its name and how to switch it on
  const apagada = (f: CatalogFeature): boolean => o.interruptores?.get(f.id)?.activa === false;
  const encendidas = conVerbos(c).filter((f) => !apagada(f)), apagadas = conVerbos(c).filter(apagada).map((f) => id(f.id));
  const aviso = apagadas.length ? [T`Switched off in this world (their verbs are not listed): ${apagadas.join(", ")}. Switch them on with «hacer» {pieza: "funciones", verbo: "poner"}, if the world lets you.`] : [];
  if (o.pieza && apagada(o.pieza)) return T`«${id(o.pieza.id)}» is switched off in this world. Switch it on with «hacer» {pieza: "funciones", verbo: "poner", campos: {funcion: "${id(o.pieza.id)}", activa: true}}, if the world lets you.`;
  const permiso = T`Your permission to build here: ${o.construir ? T("yes") : "no"}. The server decides.`;
  const palabras = plano(o.texto ?? "").split(/\s+/).filter(Boolean);
  if (!o.pieza && !palabras.length) {
    const total = encendidas.reduce((n, f) => n + f.intents.length, 0);
    return [T`This world can do ${total} things, spread over ${encendidas.length} pieces. Ask for one with «verbos» {pieza} (or search with {texto}) to see its fields, and do it with «hacer» {pieza, verbo, campos}.`, permiso, ...aviso,
      material(encendidas.map((f) => `- ${id(f.id)}: ${f.intents.map((e) => id(e.name)).join(", ")}`))].join("\n");
  }
  const dice = (e: CatalogEntry) => { const t = plano([nombre(e), e.spoken ?? "", e.describe, (e as Traducida).original ?? "", ...Object.entries(e.fields).flatMap(([k, f]) => [k, f.describe ?? ""])].join(" ")); return palabras.every((p) => t.includes(p)); };
  const verbos = (o.pieza ? [o.pieza] : encendidas).flatMap((f) => f.intents).filter(dice);
  if (!verbos.length) return T`No verb${o.pieza ? T` of «${id(o.pieza.id)}»` : ""} says «${limpia(o.texto ?? "", 60)}». Try another word, or «verbos» with nothing to see the pieces.${aviso.length ? ` ${aviso[0]}` : ""}`;
  const enteros = !!o.pieza || verbos.length <= DETALLE_MAX, piezas = [...new Set(verbos.map((e) => e.feature))];
  const dichos = piezas.filter((p) => o.permisos.has(p)).map((p) => T`- permission in ${id(p)}: ${Object.entries(o.permisos.get(p)!).map(([k, v]) => `${id(k)} = ${v === true ? T("yes") : v === false ? "no" : limpia(String(v), 60)}`).join(", ")}`);
  return [T`${verbos.length} ${verbos.length === 1 ? "verbo" : "verbos"}.${enteros ? "" : T(" There are many: ask for the piece to see the fields.")} Do them with «hacer» {pieza, verbo, campos}.`, permiso,
    ...(enteros && dichos.length < piezas.length ? [T("For pieces with no permission line, the world does not say in advance whether you may: you will know when you ask.")] : []),
    material([...(enteros ? dichos : []), ...verbos.flatMap((e) => (enteros ? detalle(e) : [`- ${id(e.feature)}.${id(e.name)}: ${limpia(e.spoken ?? e.describe, 100)}`]))])].join("\n");
}

/** An event the world sent after a request. `ajeno`: it names somebody else as who did it, so it cannot be the answer. */
export type EventoVisto = { evento: string; msg: Msg; ajeno: boolean };
export function eventoVisto(f: CatalogFeature, evento: string, msg: Msg, yo: number): EventoVisto {
  const an = f.events.find((e) => e.name === evento)?.announce, quien = an && an !== "silent" ? an.who : undefined;
  return { evento, msg, ajeno: quien !== undefined && Number(msg[quien]) !== yo };
}
/** Is this the piece's «no»? Every piece calls it `rechazado` (or `decirRechazado`) and sends it only to who asked, with its `motivo`. */
export const esRechazo = (e: EventoVisto): boolean => /rechazado$/i.test(e.evento) && typeof e.msg.motivo === "string";

const LINEAS_MAX = 12, CAMBIOS_MAX = 5;
export function lineasEventos(f: CatalogFeature, vistos: readonly EventoVisto[]): string[] {
  const l = vistos.slice(0, LINEAS_MAX).map((v) => {
    const an = f.events.find((e) => e.name === v.evento)?.announce, texto = an && an !== "silent" ? fillTemplate(an.text, v.msg).trim() : "";
    // `informe` is a report to be read whole, line by line (the dry run of a wire): it is not cut like a datum
    const informe = typeof v.msg.informe === "string" ? v.msg.informe.split("\n").map((t) => `\n  ${limpia(t, 600)}`).join("") : "";
    const datos = Object.entries(v.msg).filter(([k]) => !informe || k !== "informe").map(([k, x]) => `${id(k)}: ${limpia(String(x), 120)}`).join(", ");
    return `- ${id(v.evento)}${v.ajeno ? T(" (someone else's)") : ""}${texto ? `: «${limpia(texto, 300)}»` : ""}${datos ? ` {${limpia(datos, 500)}}` : ""}${informe}`;
  });
  return vistos.length > LINEAS_MAX ? [...l, T`- … and ${vistos.length - LINEAS_MAX} more («oir» has them if they are said aloud)`] : l;
}
/** What changed in the piece's shared state between two looks (it may be somebody else's doing: the caller says so). */
export function lineasCambios(antes: ReadonlyMap<string, Msg>, ahora: ReadonlyMap<string, Msg>): string[] {
  const l: string[] = [], corto = (v: unknown) => limpia(String(v), 60);
  for (const [k, v] of ahora) {
    const a = antes.get(k);
    if (a === v) continue;
    const difs = a ? Object.keys(v).filter((x) => a[x] !== v[x]) : [];
    if (!a) l.push(T`- state: «${id(k)}» appears`);
    else if (difs.length) l.push(T`- state of «${id(k)}»: ${difs.slice(0, 6).map((x) => `${id(x)} ${corto(a[x])} → ${corto(v[x])}`).join(", ")}`);
  }
  for (const k of antes.keys()) if (!ahora.has(k)) l.push(T`- state: «${id(k)}» disappears`);
  return l.length > CAMBIOS_MAX ? [...l.slice(0, CAMBIOS_MAX), T`- … and ${l.length - CAMBIOS_MAX} more changes`] : l;
}
