// frases — server part (Y29). The server decides: it checks the id is on the list, applies the pace (one a second,
// three in a row, as the near chat) and tells whoever is within 20 m (the speaker too) THE ID, never text. It honours the
// roles' silence and block (the same events the chat hears). The list is published as state, once, for pages and agents.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi, WorldPart } from "../../packages/feature/src/index.ts";
import { frases, CERCA_M, NOMBRE_MAX, RITMO } from "./feature.ts";
import { LISTA, textoDe } from "./frases.ts";
import { apagadaEn } from "../interruptor.ts"; // the world's switch
import { unaLinea } from "../../packages/feature/src/plano.ts";

const TICKS_POR_SEGUNDO = 20; // the sim's TICK_HZ (features import only core, schema, feature and the plug)
const nombreLimpio = (t: string): string => {
  const una = unaLinea(t);
  let out = "", n = 0;
  for (const ch of una) { const b = new TextEncoder().encode(ch).length; if (n + b > NOMBRE_MAX) break; out += ch; n += b; }
  return out.trim();
};

// Why a phrase is not said, in the world's language (ficha.json `idioma`). The house part, with no language, speaks English.
const TEXTOS = {
  en: {
    apagadas: "Fixed phrases are switched off in this world. Whoever builds here turns them on in Features › Features of this world › Fixed phrases.",
    desconocida: "Unknown phrase «{id}». Pick one of the {n} ids on the cards of «frases» (hello, thanks, help…).",
    silenciado: "You are silenced for now: nobody reads you.",
    rapido: "Too fast: wait a second and try again.",
  },
  es: {
    apagadas: "Las frases fijas están apagadas en este mundo. Quien construye las enciende en Funcionalidades › Funciones de este mundo › Frases fijas.",
    desconocida: "No existe la frase «{id}». Elige uno de los {n} id de las fichas de «frases» (hello, thanks, help…).",
    silenciado: "Estás en silencio por ahora: nadie te lee.",
    rapido: "Demasiado rápido: espera un segundo y prueba otra vez.",
  },
};

const enMundo: WorldPart = { files: [], load: (w) => (w.language === "es" ? crearFrases("es") : undefined) };

const conIdioma = (idioma: keyof typeof TEXTOS) => (api: ServerApi): void => {
  const tx = (clave: keyof (typeof TEXTOS)["en"], v: Record<string, string | number> = {}): string => TEXTOS[idioma][clave].replace(/\{(\w+)\}/g, (_m, k: string) => String(v[k] ?? ""));
  const fichas = new Map<number, { t: number; tick: number }>(); // entity -> tokens and the tick they were counted
  const callados = new Map<number, number>();        // entity -> tick until which it is silenced (the roles' «silencio»)
  const bloqueados = new Map<number, Set<number>>(); // listener -> speakers it does not read (the roles' «bloqueo»)
  const nombresPropios = new Map<number, string>();  // entity -> name chosen with /nombre

  // SW1: the world's switch (features/funciones: state «frases» { activa, fija }; no entry = on, as before). Off, the server refuses `frase` (and says how to
  // turn it on) and the list leaves the state, so the cards and the panel are empty; on again, the list is back. The funciones part starts after this one:
  // the first tick settles what it really says.
  const apagada = () => apagadaEn(api, "frases");
  let publicadas = false;
  const publicarLista = () => {
    const on = !apagada();
    if (on === publicadas) return;
    publicadas = on;
    for (const f of LISTA.frases) { if (on) api.state.set(f.id, { orden: f.orden, grupo: f.grupo, en: f.en, es: f.es }); else api.state.delete(f.id); }
  };
  publicarLista();
  api.onTick(() => { publicarLista(); });
  api.listen("funciones", "cambiada", (m) => { if (m.funcion === "frases") publicarLista(); return true; });

  const rechazar = (to: number, motivo: string) => { api.emit("rechazado", { motivo }, { to }); };
  const nombreDe = (e: number): string => nombresPropios.get(e) ?? (nombreLimpio(api.who(e)?.nombre ?? "") || `Person ${e}`);
  const tomar = (e: number): boolean => {
    const now = api.tick();
    let b = fichas.get(e);
    if (!b) fichas.set(e, (b = { t: RITMO.burst, tick: now }));
    b.t = Math.min(RITMO.burst, b.t + ((now - b.tick) * RITMO.perSecond) / TICKS_POR_SEGUNDO); b.tick = now;
    if (b.t < 1) return false;
    b.t -= 1;
    return true;
  };

  api.on("frase", (from, msg) => {
    if (apagada()) { rechazar(from, tx("apagadas")); return; }
    const id = String(msg.id ?? "");
    if (textoDe(id, "en") === null) { rechazar(from, tx("desconocida", { id: id.slice(0, 24), n: LISTA.frases.length })); return; }
    const hasta = callados.get(from);
    if (hasta !== undefined && api.tick() < hasta) { rechazar(from, tx("silenciado")); return; }
    if (!tomar(from)) { rechazar(from, tx("rapido")); return; }
    const except: number[] = [];
    for (const [p, s] of bloqueados) if (s.has(from)) except.push(p);
    api.emit("dicha", { quien: from, nombre: nombreDe(from), frase: id }, { near: from, radius: CERCA_M, except });
  });

  api.listen("roles", "bloqueo", (m) => {
    const p = Number(m.quien), h = Number(m.a);
    if (Number(m.si)) { let s = bloqueados.get(p); if (!s) bloqueados.set(p, (s = new Set())); s.add(h); }
    else { const s = bloqueados.get(p); if (s) { s.delete(h); if (!s.size) bloqueados.delete(p); } }
    return true;
  });
  api.listen("roles", "silencio", (m) => {
    const e = Number(m.quien), s = Number(m.segundos);
    if (s > 0) callados.set(e, api.tick() + s * TICKS_POR_SEGUNDO); else callados.delete(e);
    return true;
  });
  api.listen("roles", "nombreCambiado", (m) => {
    const n = nombreLimpio(String(m.nombre ?? ""));
    if (n) nombresPropios.set(Number(m.quien), n);
    return true;
  });
  api.onLeave((e) => {
    fichas.delete(e); callados.delete(e); bloqueados.delete(e); nombresPropios.delete(e);
    for (const s of bloqueados.values()) s.delete(e);
  });
};

const crearFrases = (idioma: keyof typeof TEXTOS) => serverPart(frases, conIdioma(idioma), enMundo);

export default crearFrases("en");
