// clave — server part. The server decides everything: the typed text is normalised (./normalizar.ts), hashed like a lock's
// code (the same seal as features/cerradura/sello.ts, a fresh salt per answer when the designer made it) and compared with
// every accepted hash without an early exit. Wrong tries count per person and clave: INTENTOS_MAX in a row → ESPERA_S s wait
// (memory only). It never says anything about the solution. The verdict goes to the person (`acierto` / `fallo`) and, server-only,
// to whoever uses the clave (`acertado` / `fallado`: features/misiones, features/cerradura).
import { serverPart } from "../../packages/feature/src/index.ts";
import { conmutable } from "../interruptor.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { clave, INTENTOS_MAX, ESPERA_S, ID_CLAVE } from "./feature.ts";
import type { ClaveFichero } from "./feature.ts";
import { normalizar } from "./normalizar.ts";
import { coincide } from "../sello.ts";
import { porPersona } from "../../packages/feature/src/sin-identidad.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { leerClaves } from "./feature.ts";

const TEXTOS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: { no_hay: "There is no question «{id}».", vacia: "Write an answer first.", no_es: "That is not it.", espera: "That is not it. Wait {s} s before trying again.", esperando: "Wait a little: {s} s." },
  es: { no_hay: "No hay ninguna pregunta «{id}».", vacia: "Escribe una respuesta primero.", no_es: "No es.", espera: "No es. Espera {s} s.", esperando: "Espera un poco: {s} s." },
};
const texto = (idioma: string | undefined, k: string, vars: Record<string, string | number> = {}): string =>
  (TEXTOS[idioma ?? "es"]?.[k] ?? TEXTOS.en[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => String(vars[n] ?? ""));

const enMundo: WorldPart = {
  files: ["claves.json"],
  load: (w) => {
    const leido = leerClaves(w.read("claves.json"));
    for (const pr of leido?.problemas ?? []) w.log(`[mundo] claves.json: ${pr.path}: ${pr.message} (esa línea no se usa)`);
    return leido.valor.length || w.language !== undefined ? crearClave({ claves: leido.valor, idioma: w.language }) : undefined;
  },
};
export const crearClave = (opts: { claves?: ClaveFichero[]; /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string } = {}) => conmutable(serverPart(clave, (api: ServerApi) => {
  const lista = new Map<string, ClaveFichero>();
  for (const c of opts.claves ?? []) lista.set(c.id, c);
  for (const c of lista.values()) api.state.set(c.id, { es: c.es, en: c.en }); // text of the world: the question only
  const fallos = porPersona<number>(api, new Map());      // `${clave}:${quien}` → wrong tries in a row
  const esperaHasta = porPersona<number>(api, new Map()); // same key → tick until which it must wait
  const rechazar = (e: number, motivo: string) => api.emit("rechazado", { motivo }, { to: e });

  api.on("responder", (e, m) => {
    const id = String(m.id ?? "");
    const c = lista.get(id);
    if (!ID_CLAVE.test(id) || !c) return rechazar(e, texto(opts.idioma, "no_hay", { id: id.slice(0, 16) }));
    const k = (quien: string) => `${id}:${quien}`;
    const fin = esperaHasta.get(e, k);
    if (fin !== undefined && api.tick() < fin) return rechazar(e, texto(opts.idioma, "esperando", { s: Math.max(1, Math.ceil((fin - api.tick()) / 20)) }));
    const norm = normalizar(m.texto);
    if (!norm) return rechazar(e, texto(opts.idioma, "vacia")); // nothing typed: not a try
    let bien = false;
    for (const h of c.hash) if (coincide(norm, h)) bien = true; // every hash, no early exit
    if (bien) {
      fallos.delete(e, k); esperaHasta.delete(e, k);
      api.emit("acierto", { id }, { to: e });
      api.emit("acertado", { id, quien: e }, "server");
      api.emit("senal", { senal: `clave-${id}`, quien: e }, "server"); // the cable: FUENTES_SENAL in features/disparadores/server.ts
      return;
    }
    const n = (fallos.get(e, k) ?? 0) + 1;
    let espera = 0;
    if (n >= INTENTOS_MAX) { fallos.set(e, k, 0); espera = ESPERA_S; esperaHasta.set(e, k, api.tick() + ESPERA_S * 20); } else fallos.set(e, k, n);
    api.emit("fallo", { id, aviso: espera ? texto(opts.idioma, "espera", { s: espera }) : texto(opts.idioma, "no_es"), esperaS: espera }, { to: e });
    api.emit("fallado", { id, quien: e }, "server");
    return undefined;
  });
}, enMundo));

export default crearClave();
