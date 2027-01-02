// disparadores — `probar`: the dry run of a rule. It only READS (state, adventure files, the tick clock, what the asker
// may do) and returns the report; it never emits `accion`, writes state or store, or logs. What another piece decides only
// while doing it (quest progress, the sound catalogue, a free spot…) is said as «not checked», never guessed.
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { TICK_HZ } from "./feature.ts";
import { ESQUEMA_RECEPTOR, lineasEsquemas } from "./receptor-esquema.ts";
import type { Disparador, Receptor } from "./server.ts";

export const INFORME_MAX_BYTES = 4096;
/** A text field of the wire holds this much: the report travels in several `probado`, cut between lines. */
export const PARTE_MAX_BYTES = 512;
const bytes = (t: string) => new TextEncoder().encode(t).length;
export function enPartes(informe: string): string[] {
  const partes: string[] = [];
  let actual = "";
  for (let linea of informe.split("\n")) {
    while (bytes(linea) > PARTE_MAX_BYTES) { // a line longer than a part: cut by characters
      let n = linea.length;
      while (bytes(linea.slice(0, n)) > PARTE_MAX_BYTES) n--;
      if (actual) partes.push(actual);
      partes.push(linea.slice(0, n)); actual = ""; linea = linea.slice(n);
    }
    const junta = actual ? `${actual}\n${linea}` : linea;
    if (bytes(junta) <= PARTE_MAX_BYTES) actual = junta; else { partes.push(actual); actual = linea; }
  }
  if (actual) partes.push(actual);
  return partes;
}

const EN: Record<string, string> = {
  ensayo: "Dry run of «{nombre}» ({tipo}). Nothing was done.",
  borrador: "With your unsaved changes.",
  invalida: "Invalid rule at {ruta}: {motivo}",
  lista_json: "send a JSON list of receivers.",
  sobra: "Note: {ruta} is not a field of this action; it is ignored.",
  json: "Invalid rule at regla: send a JSON object like a line of disparadores.json.",
  no_hay: "Invalid rule at disparador: there is no wire «{id}». Name one that exists or send «regla».",
  uso: "Send «disparador» (an existing wire) or «regla» (a line of disparadores.json). JSON Schema of each receiver:",
  cortado: "(The report does not fit whole.)",
  apagada: "Condition: it is off, it would NOT fire now.",
  agotada: "Condition: single use and already spent, it would NOT fire now.",
  espera: "Condition: waiting {s} s, it would NOT fire now.",
  lista: "Condition: not off, spent or waiting.",
  cooldown: "After firing it would wait {s} s.",
  solo_uso: "It would fire only once.",
  cerca: "For you: the button is within reach.",
  lejos: "For you: out of reach; get within {m} m of the button.",
  dentro: "It fires on entering the zone. You are already inside: leave and come back.",
  fuera: "It fires on entering the zone (radius {m} m). You are outside.",
  senal: "It fires when the signal «{senal}» arrives, maybe with no person: what acts on someone would do nothing.",
  candado: "Permission: it is locked; it cannot be changed until unlocked (it still fires).",
  permiso: "Permission: you may build and save this rule.",
  ajeno: "Permission: you may NOT save this rule: it changes something of another person (step {n}).",
  de_otro: "Permission: you may NOT change this wire: you did not place it. The world's owner can allow it with /ia-ajeno sí.",
  tope: "Permission: the world already has the most wires; another cannot be created.",
  al_disparar: "On firing:",
  al_salir: "When the last person leaves:",
  tras: "after {s} s, ",
  muestra: "«{x}» would be shown", ya_muestra: "«{x}» is already shown: nothing changes",
  oculta: "«{x}» would be hidden", ya_oculta: "«{x}» is already hidden: nothing changes",
  no_objeto: "there is nothing called «{x}»: nothing would happen",
  no_movedor: "there is no mover «{x}»: nothing would happen",
  vaiven: "«{x}» goes back and forth by itself: nothing changes",
  ya_lado: "«{x}» is at or heading to side {lado}: nothing changes",
  al_lado: "«{x}» would go to side {lado}",
  mueve: "«{x}» would be told to move",
  teletransporta: "whoever fires would go to ({x}, {y}, {z}), or the nearest free spot",
  vuelve_a_seguro: "whoever fires would go back to a safe spot",
  da_paso: "whoever fires would reach step {paso} of adventure «{x}» (depends on their progress: not checked)",
  no_mision: "there is no adventure «{x}»: nothing would happen",
  abre_enlace: "whoever fires would be asked to open {x}",
  suena: "«{x}» would sound (sound catalogue not checked)",
  explota: "there would be an explosion at {x}",
  da_aspecto: "whoever fires would get the look «{x}» (if the world lists it and has looks on: not checked)",
};
const ES: Record<string, string> = {
  ensayo: "Ensayo de «{nombre}» ({tipo}). No se ha hecho nada.",
  borrador: "Con tus cambios sin guardar.",
  invalida: "Regla no válida en {ruta}: {motivo}",
  lista_json: "manda una lista JSON de receptores.",
  sobra: "Aviso: {ruta} no es un campo de esta acción; se ignora.",
  json: "Regla no válida en regla: manda un objeto JSON como una línea de disparadores.json.",
  no_hay: "Regla no válida en disparador: no hay ningún cable «{id}». Di uno que exista o manda «regla».",
  uso: "Manda «disparador» (un cable que existe) o «regla» (una línea de disparadores.json). JSON Schema de cada receptor:",
  cortado: "(El informe no cabe entero.)",
  apagada: "Condición: está apagado, ahora NO dispararía.",
  agotada: "Condición: es de un solo uso y ya se gastó, ahora NO dispararía.",
  espera: "Condición: en espera {s} s, ahora NO dispararía.",
  lista: "Condición: ni apagado, ni gastado, ni en espera.",
  cooldown: "Tras disparar esperaría {s} s.",
  solo_uso: "Solo dispararía una vez.",
  cerca: "Para ti: el botón está a tu alcance.",
  lejos: "Para ti: está fuera de alcance; acércate a {m} m del botón.",
  dentro: "Se dispara al entrar en la zona. Ya estás dentro: tendrías que salir y volver.",
  fuera: "Se dispara al entrar en la zona (radio {m} m). Estás fuera.",
  senal: "Se dispara cuando llega la señal «{senal}», quizá sin persona: lo que actúa sobre alguien no haría nada.",
  candado: "Permiso: tiene candado; no se puede cambiar hasta quitarlo (dispara igual).",
  permiso: "Permiso: puedes construir y guardar esta regla.",
  ajeno: "Permiso: NO puedes guardar esta regla: cambia algo de otra persona (paso {n}).",
  de_otro: "Permiso: NO puedes cambiar este cable: no lo pusiste tú. El dueño del mundo puede permitirlo con /ia-ajeno sí.",
  tope: "Permiso: el mundo ya tiene el máximo de cables; no se puede crear otro.",
  al_disparar: "Al disparar:",
  al_salir: "Al salir la última persona:",
  tras: "a los {s} s, ",
  muestra: "se mostraría «{x}»", ya_muestra: "«{x}» ya se ve: no cambia nada",
  oculta: "se ocultaría «{x}»", ya_oculta: "«{x}» ya está oculto: no cambia nada",
  no_objeto: "no hay nada llamado «{x}»: no pasaría nada",
  no_movedor: "no hay ningún movedor «{x}»: no pasaría nada",
  vaiven: "«{x}» va y viene solo: no cambia nada",
  ya_lado: "«{x}» ya está o va al lado {lado}: no cambia nada",
  al_lado: "«{x}» iría al lado {lado}",
  mueve: "«{x}» recibiría la orden de moverse",
  teletransporta: "quien dispara iría a ({x}, {y}, {z}), o al hueco libre más cercano",
  vuelve_a_seguro: "quien dispara volvería a un sitio seguro",
  da_paso: "quien dispara llegaría al paso {paso} de la aventura «{x}» (según su avance: no comprobado)",
  no_mision: "no existe la aventura «{x}»: no pasaría nada",
  abre_enlace: "se preguntaría a quien dispara si abre {x}",
  suena: "sonaría «{x}» (catálogo de sonidos no comprobado)",
  explota: "habría una explosión en {x}",
  da_aspecto: "quien dispara recibiría el aspecto «{x}» (si el mundo lo lista y tiene aspectos: no comprobado)",
};

export type Ensayo = {
  api: ServerApi;
  idioma: string;
  lista: ReadonlyMap<string, Disparador>;
  listos: ReadonlyMap<string, number>;
  agotados: ReadonlySet<string>;
  dentro: ReadonlyMap<string, ReadonlySet<number>>;
  leer: (linea: unknown, en: (ruta: string) => void) => Disparador | string;
  aLinea: (d: Disparador) => Record<string, unknown>;
  ajeno: (e: number, rs: readonly Receptor[]) => boolean;
  /** May whoever asks NOT change this existing wire, because somebody else placed it? */
  deOtro: (e: number, id: string) => boolean;
  maxCables: number;
};

/** `regla` = a line to try: whole, or only the fields that change in the existing wire `disparador`; `receptores` =
 * its list, apart, when the line does not fit one field. */
export function ensayar(c: Ensayo, e: number, disparador: string, regla: string, receptores = ""): { ok: boolean; informe: string } {
  const textos = c.idioma === "es" ? ES : EN;
  const tx = (k: string, v: Record<string, string | number> = {}) => textos[k]!.replace(/\{(\w+)\}/g, (_, n: string) => String(v[n] ?? ""));
  const out: string[] = [];
  const fin = (ok: boolean) => {
    if (bytes(out.join("\n")) <= INFORME_MAX_BYTES) return { ok, informe: out.join("\n") };
    const cortado = tx("cortado");
    while (out.length && bytes([...out, cortado].join("\n")) > INFORME_MAX_BYTES) out.pop();
    return { ok, informe: [...out, cortado].join("\n") };
  };

  const guardada = c.lista.get(disparador), borrador = !!(regla.trim() || receptores.trim());
  let d: Disparador;
  if (borrador) {
    let crudo: unknown;
    try { crudo = JSON.parse(regla.trim() || "{}"); } catch { crudo = null; }
    if (!crudo || typeof crudo !== "object" || Array.isArray(crudo)) { out.push(tx("json")); return fin(false); }
    const linea: Record<string, unknown> = { id: disparador || "ensayo", ...(guardada ? c.aLinea(guardada) : {}), ...crudo };
    for (const [campo, texto] of [["receptores", receptores]] as const) {
      if (!texto.trim()) continue;
      try { linea[campo] = JSON.parse(texto); } catch { linea[campo] = null; }
      if (!Array.isArray(linea[campo])) { out.push(tx("invalida", { ruta: campo, motivo: tx("lista_json") })); return fin(false); }
    }
    let ruta = "regla";
    const leido = c.leer(linea, (r) => { ruta = r; });
    if (typeof leido === "string") { out.push(tx("invalida", { ruta, motivo: leido })); return fin(false); }
    d = leido;
    for (const campo of ["receptores", "al_salir"]) for (const [i, r] of ((linea[campo] ?? []) as Record<string, unknown>[]).entries()) {
      const esquema = ESQUEMA_RECEPTOR[r.accion as Receptor["accion"]];
      for (const k of Object.keys(r)) if (esquema && !Object.hasOwn(esquema.properties, k)) out.push(tx("sobra", { ruta: `${campo}[${i}].${k.slice(0, 24)}` }));
    }
  } else if (guardada) d = guardada;
  else {
    if (disparador) out.push(tx("no_hay", { id: disparador.slice(0, 16) }));
    else out.push(tx("uso"), ...lineasEsquemas());
    return fin(!disparador);
  }

  out.push(tx("ensayo", { nombre: d.nombre, tipo: d.tipo }));
  if (borrador && guardada) out.push(tx("borrador"));

  // conditions, as they are now (saving a change starts a wire fresh: no cooldown, not spent)
  const listo = borrador ? undefined : c.listos.get(d.id);
  if (d.activa === false) out.push(tx("apagada"));
  else if (!borrador && c.agotados.has(d.id)) out.push(tx("agotada"));
  else if (listo !== undefined && c.api.tick() < listo) out.push(tx("espera", { s: Math.ceil((listo - c.api.tick()) / TICK_HZ) }));
  else out.push(tx("lista"));
  const p = c.api.position(e);
  const a = p ? Math.hypot(p.x - d.x, p.z - d.z) : Infinity;
  if (d.tipo === "boton") out.push((borrador ? a <= d.alcance : c.api.within(e, d.id)) ? tx("cerca") : tx("lejos", { m: d.alcance }));
  else if (d.tipo === "zona") out.push((borrador ? a <= d.radio : c.dentro.get(d.id)?.has(e)) ? tx("dentro") : tx("fuera", { m: d.radio }));
  else out.push(tx("senal", { senal: d.senal }));
  if (d.unSoloUso) out.push(tx("solo_uso"));
  else if (d.cooldown > 0) out.push(tx("cooldown", { s: d.cooldown }));

  // permissions of whoever asks
  if (guardada?.bloqueada) out.push(tx("candado"));
  const n = [...d.receptores, ...d.alSalir].findIndex((r) => c.ajeno(e, [r]));
  if (n >= 0) out.push(tx("ajeno", { n: n + 1 }));
  else if (guardada && c.deOtro(e, disparador)) out.push(tx("de_otro"));
  else if (!guardada && c.lista.size >= c.maxCables) out.push(tx("tope"));
  else if (!guardada?.bloqueada) out.push(tx("permiso"));

  // step by step; what an earlier step would change is remembered here, never written
  const ocultos = new Map<string, boolean>(), lados = new Map<string, string>();
  const objetos = c.api.estadoDe("objetos"), personas = c.api.estadoDe("pnj"), movedores = c.api.estadoDe("movedores");
  const buscar = (t: { keys(): string[]; get(k: string): Msg | undefined }, ref: string) => (t.get(ref) ? ref : t.keys().find((k) => String(t.get(k)?.nombre ?? "") === ref));
  const aventuras = new Set(c.api.aventura("misiones").map((f) => { try { return String((JSON.parse(f.texto) as { id?: unknown }).id ?? ""); } catch { return ""; } }));
  const paso = (r: Receptor): string => {
    switch (r.accion) {
      case "muestra": case "oculta": {
        const persona = buscar(personas, r.objeto), tabla = persona ? personas : objetos, id = persona ?? buscar(objetos, r.objeto);
        if (!id) return tx("no_objeto", { x: r.objeto });
        const clave = `${persona ? "p" : "o"}:${id}`, ocultar = r.accion === "oculta", ahora = ocultos.get(clave) ?? tabla.get(id)?.oculto === true;
        ocultos.set(clave, ocultar);
        return tx(ahora === ocultar ? `ya_${r.accion}` : r.accion, { x: r.objeto });
      }
      case "mueve": {
        const v = movedores.get(r.objeto);
        if (!v) return tx("no_movedor", { x: r.objeto });
        if (v.tipo === "vaiven") return tx("vaiven", { x: r.objeto });
        if (v.tipo !== "interruptor" || !r.lado) return tx("mueve", { x: r.objeto });
        const ahora = lados.get(r.objeto) ?? (v.marcha ? "" : String(v.lado));
        lados.set(r.objeto, r.lado);
        return tx(ahora === r.lado ? "ya_lado" : "al_lado", { x: r.objeto, lado: r.lado });
      }
      case "teletransporta": return tx("teletransporta", { x: r.x, y: r.y, z: r.z });
      case "vuelve_a_seguro": return tx("vuelve_a_seguro");
      case "da_paso": return aventuras.has(r.mision) ? tx("da_paso", { x: r.mision, paso: r.paso }) : tx("no_mision", { x: r.mision });
      case "abre_enlace": return tx("abre_enlace", { x: r.enlace });
      case "suena": return tx("suena", { x: r.sonido });
      case "explota": {
        if (r.objeto && !buscar(objetos, r.objeto)) return tx("no_objeto", { x: r.objeto });
        return tx("explota", { x: r.objeto ? `«${r.objeto}»` : `(${r.x}, ${r.y}, ${r.z})` });
      }
      case "da_aspecto": return tx("da_aspecto", { x: r.aspecto });
    }
  };
  for (const [titulo, rs] of [["al_disparar", d.receptores], ["al_salir", d.alSalir]] as const) {
    if (!rs.length) continue;
    out.push(tx(titulo));
    let s = 0;
    for (const [i, r] of rs.entries()) { if (i) s += r.espera ?? 0; out.push(`${i + 1}. ${s ? tx("tras", { s }) : ""}${paso(r)}`); }
  }
  return fin(true);
}
