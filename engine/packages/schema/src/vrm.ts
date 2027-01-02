// vrm (J1): read a VRM (or any GLB) without three.js — its version, licence fields, triangles — and say whether the
// house library may take it. Used by tools/avatares-catalogo.ts and the tests; uploads of avatars (H10) can reuse it.
// Validation returns Result with error paths; it never throws.
import { explicarJson } from "../../core/src/index.ts";
import type { Issue, Result } from "../../core/src/index.ts";

/** Same number as the page refuses at runtime (packages/render/src/avatares-politica.ts TRIANGULOS_MAX). */
export const TRIANGULOS_MAX_VRM = 10_000;

type Json = { [k: string]: unknown };
export type InfoVrm = {
  version: "0" | "1" | null; bytes: number; triangulos: number; huesos: number; imagenes: number; morfos: number;
  /** licence fields normalised across VRM 0.x and 1.0 */
  licencia: { nombre: string; comercial: boolean; redistribuir: boolean | null; autor: string; titulo: string; url: string };
  meta: Json | null;
};

export function leerGlb(bytes: Uint8Array): Result<Json> {
  const issues: Issue[] = [];
  if (bytes.length < 20) return { ok: false, issues: [{ path: "glb", message: "demasiado corto para ser un GLB" }] };
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) return { ok: false, issues: [{ path: "glb.magic", message: "no empieza por «glTF»: no es un .glb/.vrm binario" }] };
  const len = dv.getUint32(12, true), type = dv.getUint32(16, true);
  if (type !== 0x4e4f534a || 20 + len > bytes.length) return { ok: false, issues: [{ path: "glb.json", message: "el primer trozo no es el JSON del glTF" }] };
  const texto = new TextDecoder().decode(bytes.subarray(20, 20 + len));
  try {
    const v: unknown = JSON.parse(texto);
    if (!objeto(v)) return mal("glb.json", "el JSON del modelo no es un objeto");
    return { ok: true, value: v };
  }
  catch (e) { issues.push({ path: "glb.json", message: `JSON roto: ${explicarJson(texto, e)}` }); return { ok: false, issues }; }
}

const objeto = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const indiceValido = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const mal = (path: string, message: string): Result<never> => ({ ok: false, issues: [{ path, message }] });

/** Triangles and morph targets of the meshes, checking the shape of everything it reads: the JSON is whatever somebody uploaded. */
function contarMallas(j: Json): Result<{ triangulos: number; morfos: number }> {
  const meshes = j.meshes ?? [], accessors = j.accessors ?? [];
  if (!Array.isArray(meshes)) return mal("meshes", "«meshes» no es una lista: vuelve a exportar el modelo");
  if (!Array.isArray(accessors)) return mal("accessors", "«accessors» no es una lista: vuelve a exportar el modelo");
  let triangulos = 0, morfos = 0;
  for (const [i, m] of meshes.entries()) {
    if (!objeto(m) || !Array.isArray(m.primitives)) return mal(`meshes[${i}].primitives`, "la malla no tiene una lista «primitives»: vuelve a exportar el modelo");
    for (const [k, p] of m.primitives.entries()) {
      const donde = `meshes[${i}].primitives[${k}]`;
      if (!objeto(p)) return mal(donde, "la primitiva no es un objeto: vuelve a exportar el modelo");
      let cual: unknown = p.indices;
      if (cual === undefined) {
        if (!objeto(p.attributes)) return mal(`${donde}.attributes`, "faltan los atributos de la primitiva: vuelve a exportar el modelo");
        cual = p.attributes.POSITION;
      }
      let n = 0;
      if (cual !== undefined) {
        if (!indiceValido(cual)) return mal(donde, "el índice de un accesor no es un número entero: vuelve a exportar el modelo");
        const cuenta = (accessors[cual] as Json | null | undefined)?.count ?? 0;
        if (typeof cuenta !== "number" || !Number.isFinite(cuenta) || cuenta < 0) return mal(`accessors[${cual}].count`, "«count» no es un número válido: vuelve a exportar el modelo");
        n = cuenta;
      }
      const mode = p.mode ?? 4;
      triangulos += mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0;
      morfos = Math.max(morfos, Array.isArray(p.targets) ? p.targets.length : 0);
    }
  }
  return { ok: true, value: { triangulos, morfos } };
}

export function infoVrm(bytes: Uint8Array): Result<InfoVrm> {
  const r = leerGlb(bytes);
  if (!r.ok) return r;
  const c = contarMallas(r.value);
  if (!c.ok) return c;
  const { triangulos, morfos } = c.value;
  const j = r.value as { images?: unknown; extensions?: Json };
  const v1 = j.extensions?.VRMC_vrm as { meta?: Json; humanoid?: { humanBones?: Json } } | undefined;
  const v0 = j.extensions?.VRM as { meta?: Json; humanoid?: { humanBones?: unknown[] } } | undefined;
  const meta = (v1?.meta ?? v0?.meta ?? null) as Json | null;
  const s = (k: string) => (typeof meta?.[k] === "string" ? (meta[k] as string) : "");
  const licencia = v1
    ? { nombre: s("licenseUrl"), comercial: ["corporation", "personalProfit"].includes(s("commercialUsage")), redistribuir: meta?.allowRedistribution === true,
        autor: Array.isArray(meta?.authors) ? (meta.authors as unknown[]).filter((a) => typeof a === "string").join(", ") : "", titulo: s("name"), url: s("otherLicenseUrl") }
    : { nombre: s("licenseName"), comercial: s("commercialUssageName") === "Allow", redistribuir: null, autor: s("author"), titulo: s("title"), url: s("otherLicenseUrl") };
  return { ok: true, value: {
    version: v1 ? "1" : v0 ? "0" : null, bytes: bytes.length, triangulos, morfos, imagenes: Array.isArray(j.images) ? j.images.length : 0,
    huesos: v1 ? Object.keys(v1.humanoid?.humanBones ?? {}).length : Array.isArray(v0?.humanoid?.humanBones) ? v0.humanoid.humanBones.length : 0,
    licencia, meta,
  } };
}

/** May the house library take this avatar? CC0 (said inside the file) and at most TRIANGULOS_MAX_VRM triangles. */
export function revisarAvatar(info: InfoVrm, max = TRIANGULOS_MAX_VRM): Issue[] {
  const out: Issue[] = [];
  if (!info.version) out.push({ path: "extensions", message: "no es un VRM (no tiene la extensión VRM ni VRMC_vrm)" });
  if (info.triangulos > max) out.push({ path: "meshes", message: `${info.triangulos} triángulos > ${max}: simplifica la malla (Blender: Decimate) o elige otro avatar` });
  const cc0 = info.version === "0" ? info.licencia.nombre === "CC0" : /creativecommons\.org\/publicdomain\/zero/.test(info.licencia.url);
  if (!cc0) out.push({ path: "meta.license", message: `licencia «${info.licencia.nombre || info.licencia.url || "ninguna"}»: la biblioteca de la casa solo toma CC0 u obra propia (docs/SABER.md §3.3)` });
  if (info.version === "0" && !info.licencia.comercial) out.push({ path: "meta.commercialUssageName", message: "el propio fichero no permite el uso comercial" });
  return out;
}

/** Licences a WORLD's own avatars may carry (entorno/avatares.json, E3): CC0, or CC BY with a visible credit. Never
 * the house library (revisarAvatar above stays CC0-only: that catalogue travels to every world). */
export type LicenciaMundo = "CC0" | "CC-BY";

/** What the VRM itself says about its licence, as one of the two a world may carry, or null (anything else: NC, SA, ND,
 * «Other», redistribution prohibited, nothing). VRM 0.x names it (`licenseName` CC0 | CC_BY); VRM 1.0 points at the
 * Creative Commons deed in `otherLicenseUrl`. The file is read, never rewritten: its metadata travels untouched. */
export function licenciaDeVrm(info: InfoVrm): LicenciaMundo | null {
  if (info.version === "0") return info.licencia.nombre === "CC0" ? "CC0" : info.licencia.nombre === "CC_BY" ? "CC-BY" : null;
  if (info.version === "1") {
    if (/creativecommons\.org\/publicdomain\/zero/.test(info.licencia.url)) return "CC0";
    if (/creativecommons\.org\/licenses\/by\/\d/.test(info.licencia.url)) return "CC-BY";
  }
  return null;
}

/** AVL1: may this uploaded .vrm stay on the server? The same file checks the page runs before it uploads, now also on the
 * server (a page can be skipped: the PUT is what stores the file). A VRM, at most `max` triangles, whose own licence says CC0
 * or CC BY (a world may carry both: it lists the CC BY ones with their credit in entorno/avatares.json) and that allows commercial
 * use (and, in VRM 1.0, redistribution). Every problem says how to fix it. Never throws. */
export function revisarVrmSubido(info: InfoVrm, max = TRIANGULOS_MAX_VRM): Issue[] {
  const propia = licenciaDeVrm(info);
  const out = revisarAvatarDelMundo(info, propia ?? "CC0", max).filter((i) => i.path !== "meta.license");
  if (!propia) out.push({ path: "meta.license", message: `licencia «${info.licencia.nombre || info.licencia.url || "ninguna"}» dentro del fichero: solo se aceptan avatares CC0 o CC BY. Pon en los metadatos del VRM (VRM 0.x: licenseName «CC0»; VRM 1.0: otherLicenseUrl con la escritura de Creative Commons) la licencia real, o elige un avatar CC0` });
  return out;
}

/** May a world carry this avatar? A VRM, at most `max` triangles, whose own licence is CC0 or CC BY and is the one the
 * world declares (a CC BY file cannot be listed as CC0: that would be relicensing it), and that allows commercial use. */
export function revisarAvatarDelMundo(info: InfoVrm, declarada: LicenciaMundo, max = TRIANGULOS_MAX_VRM): Issue[] {
  const out: Issue[] = [];
  if (!info.version) out.push({ path: "extensions", message: "no es un VRM (no tiene la extensión VRM ni VRMC_vrm)" });
  if (info.triangulos > max) out.push({ path: "meshes", message: `${info.triangulos} triángulos > ${max}: simplifica la malla (Blender: Decimate) o elige otro avatar` });
  const propia = licenciaDeVrm(info);
  if (!propia) out.push({ path: "meta.license", message: `licencia «${info.licencia.nombre || info.licencia.url || "ninguna"}» dentro del fichero: un mundo solo lleva avatares CC0 o CC BY` });
  else if (propia !== declarada) out.push({ path: "meta.license", message: `avatares.json dice ${declarada} pero el fichero dice ${propia}: la licencia del fichero no se reescribe, declárala como es` });
  if (!info.licencia.comercial) out.push({ path: info.version === "1" ? "meta.commercialUsage" : "meta.commercialUssageName", message: "el propio fichero no permite el uso comercial" });
  if (info.version === "1" && info.licencia.redistribuir !== true) out.push({ path: "meta.allowRedistribution", message: "el propio fichero no permite redistribuirlo (allowRedistribution)" });
  return out;
}

/** AVL2/AVL3: the reason given for a loose CC BY file as one's own avatar. The server sends the Spanish text in its refusal
 * event; the page (apps/plaza/avatar.ts) shows the same sentence BEFORE uploading, in the person's language: the English one. */
export const MOTIVO_CC_BY_PROPIO = "ese avatar es CC BY y el mundo no lo lista: tu avatar propio tiene que ser CC0 (o que el mundo lo añada en avatares.json)";
export const MOTIVO_CC_BY_PROPIO_EN = "that avatar is CC BY and the world does not list it: your own avatar has to be CC0 (or the world adds it in avatares.json)";

/** AVL2: may this uploaded .vrm be somebody's OWN avatar (`avatar.elegir`, tipo «subido»)? A person's own avatar stays CC0 (the
 * page asks the same). The one exception is a file the WORLD lists in entorno/avatares.json (`delMundo`: the world checked it at
 * start and shows its credit beside it), which may be CC BY. A CC BY file that is merely uploaded is not that: nobody shows its
 * credit when you walk by. Returns null = fine, or why not (short, it travels in an event of at most 160 bytes). Never throws. */
export function motivoAvatarPropio(info: Result<InfoVrm>, delMundo: boolean): string | null {
  if (delMundo) return null;
  const corto = (t: string) => { const c = [...t]; while (new TextEncoder().encode(c.join("")).length > 150) c.pop(); return c.join(""); };
  if (!info.ok) return corto(`no se puede leer ese avatar: ${info.issues[0]?.message ?? "fichero roto"}`);
  if (licenciaDeVrm(info.value) === "CC-BY") return MOTIVO_CC_BY_PROPIO;
  const problemas = revisarAvatar(info.value);
  return problemas.length ? corto(`ese avatar no vale como tuyo: ${problemas[0].message}`) : null;
}
