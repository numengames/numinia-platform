// recibo (A06-M5): what an inhabitant says and remembers after building comes from what the WORLD confirmed, never from
// what the model says it asked for. One note per build call: the object, its previous value, what was asked, what the world
// left, and what stayed undone. The reply is written here (code, Spanish or English); the next turn gets the same notes
// inside <material>, as untrusted data (object names are people's words).
import { limpia } from "./percepcion.ts";
import type { AccionObra, Resultado } from "./obra.ts";

export type Pose = { x: number; y: number; z: number; giro: number; sx: number; sy: number; sz: number };
export type Apunte = {
  accion: AccionObra;
  id: () => string;               // the object it touched ("" = unknown)
  nombre: string;                 // the object's name ("" = none)
  modelo: string;                 // library id ("" = unknown)
  antes: Pose | null;             // null = it was not there (or was never seen)
  pedido: Partial<Pose>;
  enviado: boolean;               // false = refused here, the world was never asked
  r: Resultado;                   // the world's answer; `r.luego` is filled if it arrives late
};
export type Idioma = "es" | "en";
type Estado = "hecho" | "medias" | "duda" | "no";

const CLAVES = ["x", "y", "z", "giro", "sx", "sy", "sz"] as const;
const distinto = (pedido: Partial<Pose>, hay: Pose) => CLAVES.some((k) => {
  if (pedido[k] === undefined) return false;
  const d = Math.abs(pedido[k]! - hay[k]);
  return (k === "giro" ? Math.min(d % 360, 360 - (d % 360)) : d) > 0.06;
});

/** What the world confirmed: the values of the request it answered «hecho» to, never the object as it is now (others move it too). */
function confirmado(a: Apunte): Partial<Pose> | null {
  const bien = a.r.ok || a.r.luego?.ok === true;
  const m = bien ? a.r.valores : a.accion === "colocar" && a.r.id ? a.r.primero : undefined;
  if (!m || (a.accion !== "colocar" && a.accion !== "mover")) return null;
  const p: Partial<Pose> = {};
  for (const [k, campo] of [["x", "x"], ["y", "y"], ["z", "z"], ["giro", "ry"], ["sx", "sx"], ["sy", "sy"], ["sz", "sz"]] as const)
    if (m[campo] !== undefined) p[k] = Number(m[campo]);
  if (a.accion === "colocar") { p.sx ??= 1; p.sy ??= 1; p.sz ??= 1; }
  return p;
}

export function estadoDe(a: Apunte): { estado: Estado; motivo: string; tarde: boolean } {
  const r = a.r, tarde = r.luego?.ok !== undefined;
  if (r.ok || r.luego?.ok === true) {
    const hay = confirmado(a); // a late «hecho» for the placement alone leaves the asked size undone
    return { estado: hay && distinto(a.pedido, hay as Pose) ? "medias" : "hecho", motivo: "", tarde };
  }
  const motivo = r.luego?.ok === false ? r.luego.motivo ?? "" : r.motivo ?? "";
  if (a.accion === "colocar" && r.id) return { estado: "medias", motivo, tarde }; // placed, but the size did not follow
  return { estado: r.sinConfirmar && !tarde ? "duda" : "no", motivo, tarde };
}

// ---------- the next turn's material ----------

const f = (v: number) => (Math.round(v * 10) / 10).toString();
const pose = (p: Partial<Pose>) => {
  const partes = (["x", "y", "z"] as const).filter((k) => p[k] !== undefined).map((k) => `${k} ${f(p[k]!)}`);
  if (p.giro) partes.push(`giro ${f(p.giro)}°`);
  if ([p.sx, p.sy, p.sz].some((v) => v !== undefined && v !== 1)) partes.push(`escala ${[p.sx, p.sy, p.sz].map((v) => (v === undefined ? "=" : f(v))).join("×")}`);
  return partes.join(" ") || "—";
};

/** Lines for the <material> block. `quieto`: the latest turn changed nothing (the notes, if any, are from an earlier one). */
export function lineasRecibo(apuntes: readonly Apunte[], quieto: boolean, negado = ""): string[] {
  const out = quieto ? ["En tu último turno con esta persona no cambiaste nada en el mundo."] : [];
  if (negado) out.push(`En ese turno no tenías permiso para construir: ${limpia(negado, 160)}`);
  if (!apuntes.length) return out;
  out.push(`Recibo de ${quieto ? "un encargo anterior" : "tu último encargo"} (lo que confirmó el mundo):`);
  for (const a of apuntes) {
    const { estado, motivo, tarde } = estadoDe(a);
    const como = estado === "hecho" ? `hecho${tarde ? " (el mundo confirmó tarde)" : ""}` : estado === "medias" ? `A MEDIAS: ${limpia(motivo, 160) || "quedó distinto de lo pedido"}`
      : estado === "duda" ? "SIN CONFIRMAR: el mundo no ha contestado" : `SIN HACER: ${limpia(motivo, 160)}`;
    const hay = confirmado(a);
    out.push(`- ${a.accion} · ${a.nombre ? `«${limpia(a.nombre)}»` : limpia(a.modelo, 40) || "objeto"} · ${como} · antes: ${a.antes ? pose(a.antes) : "no estaba"} · pedido: ${pose(a.pedido)} · confirmado: ${hay ? pose(hay) : estado === "hecho" ? (a.accion === "borrar" ? "quitado" : "deshecho") : "nada"}`);
  }
  return out;
}

// ---------- the reply ----------

const EN = /\b(the|please|put|place|add|move|remove|delete|undo|can|could|you|here|there|what|did|have|and|me|my|this|that|table|bench|chair|thanks)\b/gi;
const ES = /\b(pon|ponme|coloca|quita|borra|mueve|deshaz|el|la|los|las|un|una|por|favor|aqu[ií]|qu[eé]|me|y|de|eso|mesa|banco|silla|gracias|puedes|has)(?![\p{L}])/giu;
export const idiomaDe = (texto: string): Idioma => {
  const t = texto.replace(/\[[^\]]*\]/g, "");
  return (t.match(EN)?.length ?? 0) > (t.match(ES)?.length ?? 0) ? "en" : "es";
};

// The reasons come in the world's language (or this agent's Spanish); these are their English for someone who asked in English.
const EN_INGLES: readonly (readonly [RegExp, string])[] = [
  [/^no veo ese objeto|^No hay ningún objeto/i, "I can't see that object"],
  [/^el mundo no contestó/, "the world did not answer"],
  [/^el mundo no lo dejó/, "the world did not allow it"],
  [/^el mundo no abrió el encargo/, "the world did not open the request"],
  [/^el encargo sigue abierto/, "the request is still open"],
  [/^encargo cancelado/, "the request was cancelled"],
  [/^ahora no puedo construir para ti/, "I can't build for you right now"],
  [/^solo hago (\d+)/, "I only do $1 things at a time"],
  [/^mi ficha no me deja usar/, "my card does not let me do that"],
  [/es del escalón/, "my level does not let me do that"],
  [/^ese modelo no está|^Ese modelo no está/, "that model is not available"],
  [/^los números no valen/, "those numbers are not valid"],
  [/^falta la respuesta anterior/, "I am still waiting for the world"],
  [/^la orden anterior sí se hizo/, "my earlier order did go through, so I have not sent this one"],
  [/^ahora no estoy conectad/, "I am not connected to the world right now"],
  [/^Ese objeto es de otro/, "it belongs to someone else"],
  [/^Está fijado/, "it is pinned"],
  [/^Tienes (\d+) trazos/, "you already have $1 strokes"],
  [/^El mundo ya tiene todos los trazos/, "the world has all the strokes that fit"],
  [/^Si no es decorado/, "it needs a name"],
  [/^No hay nada tuyo que deshacer/, "there is nothing of yours to undo"],
  [/^No hay nada que yo te haya colocado/, "there is nothing I placed for you to undo"],
  [/^No te encuentro cerca/, "I can't find you nearby"],
  [/^Ese encargo ya terminó/, "that request is over"],
  [/^Tú no puedes construir/, "you cannot build in this world"],
  [/^Tú no tienes permiso para eso/, "you are not allowed to do that in this world"],
  [/^Las normas de entrada solo las enciende/, "only a person can switch the conditions of entry on or off; an AI cannot, even if asked"],
  [/^Tú no puedes encender/, "you cannot switch pieces on or off in this world"],
  [/^El mundo no dejó deshacer/, "the world did not let that change be taken back"],
  [/^Hoy ya te he colocado/, "I have placed all I can for you today"],
  [/^ese sitio está a más de/, "that spot is too far"],
  [/^este mundo no me deja|^No puedes construir aquí/, "this world does not let me build"],
  [/^Esta zona ya tiene/, "this area is full"],
];
export const razon = (m: string, l: Idioma): string => {
  const hallada = l === "en" ? EN_INGLES.find(([r]) => r.test(m)) : undefined;
  const t = hallada ? hallada[1].replace("$1", hallada[0].exec(m)?.[1] ?? "") : m;
  return t.replace(/ ?«o\d+»/g, "").replace(/[.\s]+$/, "");
};

const VERBO = {
  es: { colocar: ["He puesto", "poner"], mover: ["He movido", "mover"], borrar: ["He quitado", "quitar"], deshacer: ["He deshecho", "deshacer"] },
  en: { colocar: ["I placed", "place"], mover: ["I moved", "move"], borrar: ["I removed", "remove"], deshacer: ["I undid", "undo"] },
} as const;
const MODELOS: Record<string, readonly [string, string]> = { bloque: ["un bloque", "a block"], robot: ["un robot", "a robot"], farolillo: ["un farolillo", "a lantern"] };

function cosa(a: Apunte, l: Idioma): string {
  if (a.accion === "deshacer") return l === "es" ? "el último cambio" : "my last change";
  const n = limpia(a.nombre, 40).replace(/[«»“”]/g, "").trim();
  if (n) return l === "es" ? `«${n}»` : `“${n}”`;
  return MODELOS[a.modelo]?.[l === "es" ? 0 : 1] ?? (l === "es" ? "eso" : "that");
}
const lista = (x: string[], l: Idioma) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} ${l === "es" ? "y" : "and"} ${x.at(-1)}`);

const bytes = (t: string) => new TextEncoder().encode(t).length;

/** The same names told once per object; two objects of one name say how many. */
function nombres(x: readonly Apunte[], l: Idioma): string[] {
  const vistos = new Set<string>(), n = new Map<string, number>();
  for (const a of x) {
    const id = a.id();
    if (id && vistos.has(id)) continue;
    vistos.add(id);
    n.set(cosa(a, l), (n.get(cosa(a, l)) ?? 0) + 1);
  }
  return [...n].map(([que, k]) => (k > 1 ? `${que} ×${k}` : que));
}

/** The reply's receipt: only confirmed changes are claimed, and everything left undone is said, grouped by reason when it does
 * not fit one chat line. `otros`: failures that are not build notes. */
export function respuestaRecibo(apuntes: readonly Apunte[], l: Idioma, otros: readonly Resultado[] = [], varios = false, max = 190): string {
  const con = apuntes.map((a) => ({ a, ...estadoDe(a) }));
  const es = l === "es";
  const detalle = (breve: boolean) => {
    const frases: string[] = [];
    for (const accion of ["colocar", "mover", "borrar", "deshacer"] as const) {
      const x = con.filter((c) => c.estado === "hecho" && c.a.accion === accion);
      if (!x.length) continue;
      const que = nombres(x.map((c) => c.a), l);
      frases.push(`${VERBO[l][accion][0]} ${breve && x.length > 1 ? (es ? `${x.length} cosas` : `${x.length} things`) : lista(que, l)}.`);
    }
    const resto = new Map<string, { n: number; frase: (n: number) => string }>();
    const sumar = (clave: string, frase: (n: number) => string) => { const v = resto.get(clave); if (v) v.n++; else resto.set(clave, { n: 1, frase }); };
    const hechas = frases.length;
    for (const { a, estado, motivo } of [...con].sort((x, y) => Number(y.estado === "no") - Number(x.estado === "no"))) {
      if (estado === "hecho") continue;
      const verbo = VERBO[l][a.accion], que = cosa(a, l), por = razon(motivo, l);
      const varias = (n: number, una: string) => (n > 1 ? (es ? `${n} cosas` : `${n} things`) : una);
      const clave = `${estado} ${a.accion} ${por}${breve ? "" : ` ${que}`}`;
      if (estado === "medias") sumar(clave, (n) => `${verbo[0]} ${varias(n, que)}, ${es ? "pero no con todo lo pedido" : "but not all as asked"}${por ? `: ${por}` : ""}.`);
      else if (estado === "duda") sumar(clave, (n) => (es ? `No sé si llegué a ${verbo[1]} ${varias(n, que)}: el mundo no ha contestado.` : `I don't know if I managed to ${verbo[1]} ${varias(n, que)}: the world has not answered.`));
      else sumar(clave, (n) => `${es ? "No pude" : "I couldn't"} ${verbo[1]} ${varias(n, que)}: ${por}.`);
    }
    for (const v of resto.values()) frases.push(v.frase(v.n));
    for (const o of otros) {
      const que = o.accion === "todo" ? (es ? "con el resto" : "do the rest") : es ? o.accion : "do something else";
      frases.push(`${es ? "No pude" : "I couldn't"} ${que}: ${razon(o.motivo ?? "", l)}.`);
    }
    // A refusal is read first, as the answer to what was just said; what was done comes after.
    if (otros.length || con.some((c) => c.estado === "no")) frases.push(...frases.splice(0, hechas));
    // Several things were asked and all that was sent is done: say that this is all, so a missing one is noticed.
    if (varios && !resto.size && !otros.length) frases.push(es ? "Nada más por ahora." : "Nothing else for now.");
    return frases.join(" ");
  };
  // Too long for one line: counts, and one group per reason. `corto` shortens each reason; `cabe` names as many as fit.
  // «Eso sí:» / «That said,» may go in front: a sentence with a verb, each reason in brackets (no second colon).
  const sinHacer = (cuantos: string) => `${es ? "Dejé sin hacer" : "I left undone"} ${cuantos}`;
  const porMotivo = (corto: number) => {
    const hechos = con.filter((c) => c.estado === "hecho").length, dudas = con.filter((c) => c.estado === "duda").length;
    const motivos = new Map<string, number>(), medias = con.filter((c) => c.estado === "medias").length;
    for (const m of [...con.filter((c) => c.estado === "no").map((c) => c.motivo), ...otros.map((o) => o.motivo ?? "")]) {
      let por = razon(m, l);
      if (por.length > corto) por = `${por.slice(0, corto - 1).trimEnd()}…`;
      motivos.set(por, (motivos.get(por) ?? 0) + 1);
    }
    const cabeza: string[] = [];
    if (hechos) cabeza.push(es ? `${hechos} ${hechos > 1 ? "cambios hechos" : "cambio hecho"}.` : `${hechos} ${hechos > 1 ? "changes" : "change"} done.`);
    if (medias) cabeza.push(es ? `${medias} a medias.` : `${medias} half done.`);
    if (dudas) cabeza.push(es ? `${dudas} sin confirmar.` : `${dudas} unconfirmed.`);
    const grupos = motivos.size ? [`${sinHacer([...motivos].map(([por, n]) => `${n} (${por})`).join(", "))}.`] : [];
    const entero = [...grupos, ...cabeza].join(" ");
    return bytes(entero) <= max ? entero : null;
  };
  for (const t of [detalle(false), detalle(true)]) if (bytes(t) <= max) return t;
  for (const corto of [200, 40, 30, 22, 16]) { const t = porMotivo(corto); if (t) return t; }
  // Still too long (many different reasons): totals, what was not done first and with one reason if it fits.
  const n = (e: Estado) => con.filter((c) => c.estado === e).length;
  const no = n("no") + otros.length, hechos = n("hecho");
  const resto = [n("medias") && `${n("medias")} ${es ? "a medias" : "half done"}`, n("duda") && `${n("duda")} ${es ? "sin confirmar" : "unconfirmed"}`,
    hechos && (es ? `${hechos} ${hechos > 1 ? "hechos" : "hecho"}` : `${hechos} done`)].filter(Boolean) as string[];
  const primero = razon(con.find((c) => c.estado === "no")?.motivo ?? otros[0]?.motivo ?? "", l);
  const totales = (por: string) => `${[no && `${sinHacer(String(no))}${por}`, ...resto].filter(Boolean).join(", ")}.`;
  const con1 = totales(primero ? ` (${es ? "uno" : "one"}: ${primero})` : "");
  return bytes(con1) <= max ? con1 : totales("");
}

/** Did the person (their words after calling the name) ask for more than one thing? */
export const pideVarios = (texto: string): boolean => /(?<![\p{L}])(y|and|además|also)(?![\p{L}])/iu.test(texto.replace(/\[[^\]]*\]/g, ""));

// ---------- the model's own words ----------
// They are kept. The receipt beside them tells the truth; no general list of phrasings decides what goes.

const frases = (t: string): string[] => t.split(/(?<=[.!?…]["»”)]*)\s+/).map((x) => x.trim()).filter(Boolean);
const PAREJAS = [["mesa", "table"], ["banco", "bench"], ["silla", "chair"], ["bloque", "block"], ["pared", "wall"], ["farolillo", "lantern"], ["robot", "robot"]];
const escapa = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const conPareja = (x: string) => PAREJAS.find((p) => p.includes(x)) ?? [x];
const cosasDe = (a: Apunte) => [limpia(a.nombre).toLowerCase(), a.modelo].filter(Boolean).flatMap(conPareja);

/** A sentence that is nothing but «done». Closed list. */
const VACIAS = /^[¡\s]*(?:hecho|listo|done)\s*[.!]*$/i;
const PRIMERA: Record<AccionObra, string> = {
  colocar: "(?:he (?:puesto|colocado|construido|creado|añadido)|puse|coloqué|pongo|i(?:'ve| have)?(?: just)? (?:put|placed|added|built))",
  mover: "(?:he (?:movido|girado)|moví|giré|muevo|i(?:'ve| have)?(?: just)? (?:moved|turned))",
  borrar: "(?:he (?:quitado|borrado)|quité|borré|quito|i(?:'ve| have)?(?: just)? (?:removed|deleted))",
  deshacer: "(?:he deshecho|deshice|i(?:'ve| have)? undone|i undid)",
};
const DET = "(?:(?:el|la|los|las|un|una|tu|the|a|an|your) )?";
/** The same, with plurals, numbers and «otro», only to notice a claim (never to remove a sentence). */
const DETS = "(?:(?:el|la|los|las|un|una|unos|unas|tu|tus|otr[oa]s?|dos|tres|cuatro|cinco|seis|the|a|an|your|another|other|some|two|three|four|five|six|\\d+) ){0,3}";
/** Past only: «pongo», «muevo», «quito» tell a habit or an offer as often as a change. */
const pasado = (accion: AccionObra) => PRIMERA[accion].replace("|pongo", "").replace("|muevo", "").replace("|quito", "");

/** The model's text in a turn that asked for changes: it loses only (a) an empty «done» sentence and (b) a sentence that is, whole,
 * a first-person claim about a thing whose change was refused or not confirmed. A sentence that says anything else stays. */
export function sinFalsas(texto: string, actuales: readonly Apunte[]): string {
  const hechas = actuales.filter((a) => estadoDe(a).estado === "hecho");
  const falsa = (f: string) => VACIAS.test(f) || actuales.some((a) => estadoDe(a).estado !== "hecho" && cosasDe(a).some((x) =>
    !hechas.some((h) => cosasDe(h).includes(x)) // two of the same name, one done: in doubt, keep
    && new RegExp(`^[¡\\s]*(?:(?:sí|claro|vale|ya),? )*(?:te )?${PRIMERA[a.accion]} ${DET}«?${escapa(x)}»?(?: (?:ahí|aquí|there|here))?\\s*[.!…]*$`, "iu").test(f)));
  const todas = frases(texto), quedan = todas.filter((f) => !falsa(f));
  return quedan.length === todas.length ? texto : quedan.join(" ");
}

/** In a turn that changed nothing: does the text say, in first person, that it put, moved or removed a thing of the world that no
 * recent receipt has? `cosas`: the library's names. Nothing is removed; the caller only adds a short note. */
export function afirmaSinRecibo(texto: string, confirmados: readonly Apunte[], cosas: readonly string[] = []): boolean {
  const todas = [...new Set([...PAREJAS.flat(), ...cosas.map((c) => c.toLowerCase()), ...confirmados.flatMap(cosasDe)])].filter(Boolean).map(escapa).join("|");
  return frases(texto).some((f) => !/\?["»”)]*$/.test(f) && !/^[¡¿\s]*(?:si(?![\p{L},])|(?:if|ayer|yesterday)(?!\p{L}))/iu.test(f) && (Object.keys(PRIMERA) as AccionObra[]).some((accion) => {
    const m = new RegExp(`(?<![\\p{L}])(?<!(?<!\\p{L})(?:no|nunca|jamás|tampoco|ni|never|not|neither|nor) (?:(?:te|os|me|le|les|lo|la|los|las|have) ){0,2})${pasado(accion)} ${DETS}«?(${todas})(?:s|es)?(?![\\p{L}])`, "iu").exec(f);
    return !!m && !confirmados.some((a) => a.accion === accion && ["hecho", "medias"].includes(estadoDe(a).estado) && cosasDe(a).includes(m[1]!.toLowerCase()));
  }));
}

/** The confirmed changes the model already told, each in a sentence that is only that claim. `todo`: it said nothing else, so there
 * is nothing to correct. A thing shared with another note is left out: in doubt, the receipt repeats it. */
export function yaDichas(voz: string, actuales: readonly Apunte[]): { dichas: Set<Apunte>; todo: boolean } {
  const dichas = new Set<Apunte>();
  const todo = frases(voz).map((f) => {
    const a = actuales.find((n) => estadoDe(n).estado === "hecho" && cosasDe(n).some((x) => !actuales.some((o) => o !== n && cosasDe(o).includes(x))
      && new RegExp(`^[¡\\s]*(?:(?:sí|claro|vale|ya),? )*(?:te )?${pasado(n.accion)} ${DET}«?${escapa(x)}»?\\s*[.!]*$`, "iu").test(f)));
    if (a) dichas.add(a);
    return !!a;
  }).every(Boolean);
  return { dichas, todo };
}

/** The model's text in front of the receipt, in one chat line. The receipt's room is taken first; the text is what gets cut. */
export function juntar(voz: string, recibo: string, max = 190): string {
  if (!voz) return recibo;
  if (bytes(`${voz} ${recibo}`) <= max) return `${voz} ${recibo}`;
  let antes = "";
  for (const f of frases(voz)) {
    if (bytes(`${antes}${antes ? " " : ""}${f} ${recibo}`) > max) break;
    antes = `${antes}${antes ? " " : ""}${f}`;
  }
  if (antes) return `${antes} ${recibo}`;
  // Not even the first sentence fits whole: cut it at a word rather than losing the voice.
  let corta = frases(voz)[0] ?? "";
  while (corta.includes(" ") && bytes(`${corta}… ${recibo}`) > max) corta = corta.slice(0, corta.lastIndexOf(" "));
  return corta.length >= 24 && bytes(`${corta}… ${recibo}`) <= max ? `${corta}… ${recibo}` : recibo;
}

/** `antes`: there are earlier confirmed changes, so «nothing» is only about now. */
export const sinCambios = (l: Idioma, antes = false): string => (l === "es" ? `${antes ? "Ahora no" : "No"} he cambiado nada en el mundo.` : `I haven't changed anything ${antes ? "just now" : "in the world"}.`);
