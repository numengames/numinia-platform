// sonido · la tabla de sonidos PROPIA del mundo (entorno/sonidos.json) — lo que un mundo suma al catálogo de la casa.
//   entorno/sonidos.json   { "schema": "numinia-engine/sonidos-mundo@1", "sonidos": [{ id, bus, prioridad, cooldown_ms, texto,
//                            procedencia: { licencia: "CC0-1.0", autor, fuente }, sha256, bytes, duracion_s?, bucle?, respaldo_sha256? }] }
//   datos/activos/<sha256>.opus   el fichero de cada sonido, por su contenido (como cualquier otra subida: se sirve en /a/<sha256>.opus)
// El servidor lo lee junto a `features/sonido/catalogo.json` (el de la casa): los ids del mundo suenan igual que los de la casa
// (mismo evento `suena`, misma semilla, mismo texto accesible) y el cable de un mundo los nombra igual. La página no se entera
// de la diferencia: pide `GET /sonidos.json` y los ficheros por sha256, bajo demanda, nunca dentro del paquete de arranque.
// Reglas (AGENTS.md, principios 2 y 3): solo CC0-1.0, cada fila con su procedencia completa; un efecto pesa como mucho
// `EFECTO_MAX_BYTES` (450 kB, el tope del móvil); como mucho `SONIDOS_MUNDO_MAX` filas. Cada fila mala se queda fuera con su
// motivo (el resto suena); un mundo sin fichero suena como siempre. Nunca lanza.
import { BUSES_SONIDO, COOLDOWN_MAX_MS, ID_SONIDO_RE, PRIORIDAD_MAX } from "./feature.ts";
import type { BusSonido } from "./feature.ts";
import { num as numero } from "../valores.ts";
import { recorta, unaLinea } from "../../packages/feature/src/plano.ts";

export const FICHERO_SONIDOS_MUNDO = "sonidos.json";
export const ESQUEMA_SONIDOS_MUNDO = "numinia-engine/sonidos-mundo@1";
/** Lo máximo que pesa el fichero de un sonido del mundo (bytes): el tope de efectos del móvil, 450 kB. */
export const EFECTO_MAX_BYTES = 450_000;
/** Filas que un mundo puede sumar (los 55 cues de una sala de rol caben con holgura). */
export const SONIDOS_MUNDO_MAX = 96;

export type SonidoMundo = {
  id: string; bus: BusSonido; prioridad: number; cooldown_ms: number; texto: string; bucle: boolean; duracion_s: number;
  procedencia: { licencia: "CC0-1.0"; autor: string; fuente: string };
  sha256: string; bytes: number; respaldo_sha256: string;
};
export type LeidoSonidosMundo = { sonidos: SonidoMundo[]; problemas: string[] };

const HEX64 = /^[0-9a-f]{64}$/;
const limpio = (t: unknown, max: number): string => recorta(unaLinea(t), max);

/** `entorno/sonidos.json` ya leído (`crudo` = su JSON; undefined/null = no hay fichero → null). */
export function leerSonidosMundo(crudo: unknown): LeidoSonidosMundo | null {
  if (crudo === undefined || crudo === null) return null;
  const problemas: string[] = [], sonidos: SonidoMundo[] = [];
  const o = (typeof crudo === "object" && !Array.isArray(crudo) ? crudo : {}) as Record<string, unknown>;
  if (typeof crudo !== "object" || Array.isArray(crudo)) problemas.push(`${FICHERO_SONIDOS_MUNDO}: debe ser un objeto { "schema": "${ESQUEMA_SONIDOS_MUNDO}", "sonidos": [...] }`);
  else if (o.schema !== ESQUEMA_SONIDOS_MUNDO) problemas.push(`${FICHERO_SONIDOS_MUNDO}: schema «${limpio(o.schema, 40)}» no es «${ESQUEMA_SONIDOS_MUNDO}»: lo leo igual, pero puede no encajar`);
  if (o.sonidos !== undefined && !Array.isArray(o.sonidos)) { problemas.push(`${FICHERO_SONIDOS_MUNDO}: «sonidos» debe ser una lista de { id, bus, prioridad, cooldown_ms, texto, procedencia, sha256, bytes }`); return { sonidos, problemas }; }
  const vistos = new Set<string>();
  let sobran = 0;
  (Array.isArray(o.sonidos) ? o.sonidos : []).forEach((x, i) => {
    const s = (x ?? {}) as Record<string, unknown>, id = limpio(s.id, 40), en = `sonidos[${i}] «${id.slice(0, 32)}»`;
    const mal = (m: string): void => { problemas.push(`${en}: ${m}: ese sonido no suena`); };
    if (!ID_SONIDO_RE.test(id)) return mal("id: minúsculas, cifras, guiones y rayas bajas, hasta 32");
    if (vistos.has(id)) return mal("id repetido (se queda el primero)");
    if (sonidos.length >= SONIDOS_MUNDO_MAX) { if (!sobran++) problemas.push(`sonidos: como mucho ${SONIDOS_MUNDO_MAX} por mundo (los demás no suenan)`); return; }
    const bus = String(s.bus ?? "");
    if (!(BUSES_SONIDO as readonly string[]).includes(bus) || bus === "master") return mal(`bus debe ser uno de ${BUSES_SONIDO.filter((b) => b !== "master").join(", ")}`);
    const prioridad = numero(s.prioridad), cooldown = numero(s.cooldown_ms);
    if (prioridad === null || prioridad < 0 || prioridad > PRIORIDAD_MAX) return mal(`prioridad: un número de 0 a ${PRIORIDAD_MAX}`);
    if (cooldown === null || cooldown < 0 || cooldown > COOLDOWN_MAX_MS) return mal(`cooldown_ms: un número de 0 a ${COOLDOWN_MAX_MS}`);
    const texto = limpio(s.texto, 120);
    if (!texto) return mal("falta «texto»: todo sonido lleva el suyo para quien no oye (XAUR, WCAG 2.2)");
    const p = (s.procedencia ?? {}) as Record<string, unknown>, autor = limpio(p.autor, 80), fuente = limpio(p.fuente, 200);
    if (p.licencia !== "CC0-1.0") return mal(`procedencia.licencia «${limpio(p.licencia, 24)}»: solo entra CC0-1.0 (docs/SABER.md §3.3)`);
    if (!autor || !fuente) return mal("procedencia: falta «autor» o «fuente» (de dónde sale, para poder comprobarlo)");
    const sha = String(s.sha256 ?? "");
    if (!HEX64.test(sha)) return mal("sha256: 64 caracteres hexadecimales; el fichero es datos/activos/<sha256>.opus");
    const bytes = numero(s.bytes);
    if (bytes === null || bytes <= 0) return mal("bytes: lo que pesa el .opus, en bytes");
    if (bytes > EFECTO_MAX_BYTES) return mal(`bytes ${Math.round(bytes)}: un efecto pesa como mucho ${EFECTO_MAX_BYTES} (450 kB, el tope del móvil)`);
    const respaldo = s.respaldo_sha256 === undefined ? "" : String(s.respaldo_sha256);
    if (respaldo !== "" && !HEX64.test(respaldo)) return mal("respaldo_sha256: 64 hexadecimales del .m4a (Safari), o quítalo");
    vistos.add(id);
    sonidos.push({
      id, bus: bus as BusSonido, prioridad: Math.round(prioridad), cooldown_ms: Math.round(cooldown), texto, bucle: s.bucle === true,
      duracion_s: Math.max(0, Math.min(600, numero(s.duracion_s) ?? 0)),
      procedencia: { licencia: "CC0-1.0", autor, fuente }, sha256: sha, bytes: Math.round(bytes), respaldo_sha256: respaldo,
    });
  });
  return { sonidos, problemas };
}
