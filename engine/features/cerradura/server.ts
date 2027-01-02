// cerradura — server part (D-042). The server decides everything: who may build (api.puede), whether a code
// matches (store only, never in state; kept as a salted hash, never in clear: ./sello.ts), whether a guest holds the key a lock
// asks for (store, by guest id, I1). Wrong tries in a row count per lock per guest; past INTENTOS_MAX the lock makes the next
// try wait ESPERA_MS (a code lock cannot be brute-forced from the page faster than that, on top of the intent's own rate limit).
// A world saved before the hash kept the code in clear under `c:<id>`: on load each one is sealed once, the old key removed and the
// saved files rewritten, so the world zip no longer carries a plain code.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { cerradura, METODOS, CODIGO_MIN, CODIGO_MAX, NOMBRE_MAX, INTENTOS_MAX, ESPERA_MS } from "./feature.ts";
import type { Metodo } from "./feature.ts";
import { coincide, sellar } from "./sello.ts";
import { textoCerradura } from "./textos.ts";
import { apagadaEn } from "../interruptor.ts"; // the world's switch
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { cortar } from "../valores.ts";
import { porPersona } from "../../packages/feature/src/sin-identidad.ts";

const ES_CIFRAS = /^[0-9]+$/;
const esId = (v: unknown) => /^[a-z0-9-]{1,16}$/.test(String(v ?? ""));
const esCodigo = (v: unknown) => { const s = String(v ?? ""); return s.length >= CODIGO_MIN && s.length <= CODIGO_MAX && ES_CIFRAS.test(s); };

/** Store keys: the seal of lock `<id>`'s code, the wrong-try counter of guest `<quien>` on lock `<id>`, and the old clear code (read once, then migrated away). */
export const CLAVE_SELLO = (id: string) => `h:${id}`;
export const CLAVE_FALLOS = (id: string, quien: string) => `i:${id}:${quien}`;
const CLAVE_ANTIGUA = (id: string) => `c:${id}`;

const enMundo: WorldPart = {
  files: [],
  load: (w) => {
    return w.language !== undefined ? crearCerradura({ idioma: w.language }) : undefined;
  },
};
export const crearCerradura = (opts: { /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string } = {}) => serverPart(cerradura, (api: ServerApi) => {
  const tx = (clave: string, vars?: Record<string, string | number>) => textoCerradura(opts.idioma, clave, vars);
  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: cortar(motivo, 200) }, { to: e }); return false; };
  // SW1: the world's switch (features/funciones: state «cerradura» { activa, fija }; no entry = on, as before). Off, the server refuses every verb and says how to turn it on.
  const apagada = () => apagadaEn(api, "cerradura");
  const SI_APAGADA = "Las cerraduras están apagadas en este mundo. Quien construye las enciende en Funcionalidades › Funciones de este mundo › Cerraduras.";
  const puede = (e: number) => api.puede(e, "construir") || rechazar(e, tx("no_construir"));
  const avisar = (e: number) => api.emit("permiso", { construir: api.puede(e, "construir") }, { to: e });
  api.onJoin(avisar);
  api.onIdentify((e) => avisar(e));
  api.listen("roles", "cambio", (m) => { avisar(Number(m.quien)); return true; });

  // A world saved before the hash: seal every clear code once (the seal is kept, the clear key goes) and rewrite the saved files.
  let migradas = 0;
  for (const k of api.store.keys()) {
    if (!k.startsWith("c:")) continue;
    const id = k.slice(2), claro = api.store.get(k);
    if (typeof claro === "string" && esCodigo(claro) && api.store.get(CLAVE_SELLO(id)) === undefined) api.store.set(CLAVE_SELLO(id), sellar(claro));
    api.store.delete(k); migradas++;
  }
  if (migradas) { api.store.purge?.(); api.log(`${migradas} código(s) guardados en claro pasan a guardarse con sal y huella; los ficheros de datos se reescriben`); }

  const guardado = porPersona<unknown>(api, api.store); // keys and wrong tries; without identity, only while here
  const claveLlave = (llave: string) => (quien: string) => `k:${quien}:${llave}`;
  const tieneLlave = (e: number, llave: string): boolean => !!guardado.get(e, claveLlave(llave));

  const esperaHasta = porPersona<number>(api, new Map()); // `${idCerradura}:${quienId}` -> tick hasta el que hay que esperar

  api.on("abrir", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    const id = String(m.id ?? "");
    const c = api.state.get(id);
    if (!c) return rechazar(e, tx("no_hay", { id }));
    if (c.abierta) return rechazar(e, tx("ya_abierta"));
    if (c.metodo === "palabra") return rechazar(e, tx("palabra_pide")); // opened by a written answer (features/clave), not by this verb
    const fc = (quien: string) => `${id}:${quien}`, contador = (quien: string) => CLAVE_FALLOS(id, quien);
    const esperaFin = esperaHasta.get(e, fc);
    if (esperaFin !== undefined && api.tick() < esperaFin) return rechazar(e, tx("espera"));
    let abre: boolean;
    if (c.metodo === "llave") {
      abre = tieneLlave(e, String(c.llave));
    } else {
      const codigo = String(m.codigo ?? "");
      if (!esCodigo(codigo)) return rechazar(e, tx("codigo_forma", { min: CODIGO_MIN, max: CODIGO_MAX }));
      abre = coincide(codigo, api.store.get(CLAVE_SELLO(id)));
    }
    if (!abre) {
      const n = Number(guardado.get(e, contador) ?? 0) + 1;
      guardado.set(e, contador, n);
      if (n >= INTENTOS_MAX) { esperaHasta.set(e, fc, api.tick() + Math.ceil(ESPERA_MS / 50)); guardado.set(e, contador, 0); }
      return rechazar(e, c.metodo === "llave" ? tx("llave_no") : tx("codigo_no"));
    }
    guardado.set(e, contador, 0);
    api.state.set(id, { ...c, abierta: true }, { at: { x: Number(c.x), z: Number(c.z) } });
    api.emit("abierta", { id, evento: String(c.evento ?? ""), x: Number(c.x), z: Number(c.z) }, { to: e });
    return undefined;
  });

  // `palabra` locks: a right written answer (features/clave, server-only `acertado`) opens every closed lock that asks that clave, for everyone.
  api.listen("clave", "acertado", (m) => {
    if (apagada()) return false;
    const id = String(m.id ?? ""), e = Number(m.quien);
    let abrio = false;
    for (const k of api.state.keys()) {
      const c = api.state.get(k);
      if (!c || c.metodo !== "palabra" || c.clave !== id || c.abierta) continue;
      api.state.set(k, { ...c, abierta: true }, { at: { x: Number(c.x), z: Number(c.z) } });
      api.emit("abierta", { id: k, evento: String(c.evento ?? ""), x: Number(c.x), z: Number(c.z) }, { to: e });
      abrio = true;
    }
    return abrio;
  });

  api.on("poner", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    if (!puede(e)) return;
    const id = String(m.id ?? "");
    if (!esId(id)) return rechazar(e, tx("id_forma"));
    const metodo = String(m.metodo ?? "") as Metodo;
    if (!(METODOS as readonly string[]).includes(metodo)) return rechazar(e, tx("metodo_forma", { a: `${METODOS[0]}, ${METODOS[1]}`, b: METODOS[2] }));
    const nombre = cortar(String(m.nombre ?? "Cerradura"), NOMBRE_MAX) || "Cerradura";
    const evento = String(m.evento ?? "");
    if (evento && !/^[a-z0-9_-]{1,32}$/.test(evento)) return rechazar(e, tx("evento_forma"));
    let sello = "";
    if (metodo === "codigo") {
      const codigo = String(m.codigo ?? "");
      if (!esCodigo(codigo)) return rechazar(e, tx("codigo_forma_poner", { min: CODIGO_MIN, max: CODIGO_MAX }));
      sello = sellar(codigo); // a fresh salt for every placement
    } else if (metodo === "llave" && !esId(m.llave)) return rechazar(e, tx("llave_forma"));
    const palabra = metodo === "palabra" ? String(m.clave ?? "") : "";
    if (metodo === "palabra" && !esId(palabra)) return rechazar(e, tx("clave_forma"));
    const ok = api.state.set(id, { metodo, llave: metodo === "llave" ? String(m.llave ?? "") : "", abierta: false, nombre, x: Number(m.x), y: Number(m.y ?? 0), z: Number(m.z), evento, clave: palabra }, { at: { x: Number(m.x), z: Number(m.z) } });
    if (!ok) return rechazar(e, tx("no_cabe"));
    if (metodo === "codigo") api.store.set(CLAVE_SELLO(id), sello); else api.store.delete(CLAVE_SELLO(id));
    api.store.delete(CLAVE_ANTIGUA(id));
    api.emit("hecho", { id, accion: "poner" }, { to: e });
    return undefined;
  });

  api.on("quitar", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    if (!puede(e)) return;
    const id = String(m.id ?? "");
    if (!api.state.get(id)) return rechazar(e, tx("no_hay", { id }));
    api.state.delete(id);
    api.store.delete(CLAVE_SELLO(id));
    api.store.delete(CLAVE_ANTIGUA(id));
    api.emit("hecho", { id, accion: "quitar" }, { to: e });
    return undefined;
  });

  api.on("dar", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    if (!puede(e)) return;
    const llave = String(m.llave ?? "");
    if (!esId(llave)) return rechazar(e, tx("llave_forma"));
    guardado.set(e, claveLlave(llave), true);
    api.emit("tuLlave", { llave }, { to: e });
    return undefined;
  });
}, enMundo);

export default crearCerradura();
