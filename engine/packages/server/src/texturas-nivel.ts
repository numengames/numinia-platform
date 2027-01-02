// texturas-nivel (A04-M5): copies of a .glb whose textures are no bigger than a device tier's picture size (limits.json
// image_px_max), so a phone does not download desktop textures. /a/<sha256>.glb?px=1024|512 sends them (activos.ts); the top
// tier never asks. Only the pictures change: the file is rewritten at byte level (the JSON and the ranges of the images inside
// the binary chunk), so meshes, nodes, animations, compression and unknown extensions come out exactly as they went in.
// Each picture keeps its format (PNG stays lossless, a lossless WebP stays lossless), so no extension is added.
// What cannot be shrunk (KTX2, a picture outside the binary chunk, shared bytes, too big to decode) stays, and `motivo` says so.
import { createHash } from "node:crypto";
import { IMAGEN_PX_COPIAS, medidasImagen } from "../../net/src/ficheros.ts";
import { codificadorTextura } from "./optimizar.ts";

/** The tiers that get a copy of a model: every size below the top one. */
export const PX_GLB: readonly number[] = IMAGEN_PX_COPIAS.slice(1);
export type CopiasGlb = { copias: { px: number; bytes: Uint8Array }[]; motivo?: string };
/** Made pictures, by source hash and size: a model and its levels of detail carry the same ones. */
export type Hechas = Map<string, Uint8Array | string>;

type Obj = Record<string, any>;
const MIME: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

function leer(b: Uint8Array): { json: Obj; bin: Uint8Array } | null {
  if (b.length < 28) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), n = dv.getUint32(12, true), o = 20 + n;
  if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(16, true) !== 0x4e4f534a || o + 8 > b.length || dv.getUint32(o + 4, true) !== 0x004e4942) return null;
  if (o + 8 + dv.getUint32(o, true) !== b.length) return null; // a third chunk would be lost
  try { return { json: JSON.parse(new TextDecoder().decode(b.subarray(20, o))), bin: b.subarray(o + 8) }; } catch { return null; }
}

function escribir(json: Obj, bin: Uint8Array): Uint8Array {
  const j = new TextEncoder().encode(JSON.stringify(json)), nj = (j.length + 3) & ~3, nb = (bin.length + 3) & ~3;
  const out = new Uint8Array(12 + 8 + nj + 8 + nb), dv = new DataView(out.buffer);
  [0x46546c67, 2, out.length, nj, 0x4e4f534a].forEach((v, i) => dv.setUint32(i * 4, v, true));
  out.fill(0x20, 20, 20 + nj); out.set(j, 20);
  dv.setUint32(20 + nj, nb, true); dv.setUint32(24 + nj, 0x004e4942, true); out.set(bin, 28 + nj);
  return out;
}

/** Images whose alpha is seen as transparency (their colour is averaged weighted by it); in any other, the four channels are data. */
function conTransparencia(json: Obj): Set<number> {
  const s = new Set<number>();
  for (const m of json.materials ?? []) {
    if (m?.alphaMode !== "BLEND" && m?.alphaMode !== "MASK") continue;
    for (const t of [m.pbrMetallicRoughness?.baseColorTexture, m.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture]) {
      const tex = json.textures?.[t?.index];
      const img = tex?.extensions?.EXT_texture_webp?.source ?? tex?.source;
      if (img !== undefined) s.add(img);
    }
  }
  return s;
}

/** The copies of `glb` for the tiers it has a bigger picture than. Never throws. */
export async function copiasGlb(glb: Uint8Array, hechas: Hechas = new Map()): Promise<CopiasGlb> {
  const g = leer(glb);
  if (!g) return { copias: [], motivo: "no es un .glb con su bloque binario" };
  const { json, bin } = g, imagenes: Obj[] = json.images ?? [], vistas: Obj[] = json.bufferViews ?? [];
  // every range of the binary chunk something points at: the plain views and the compressed ones (meshopt)
  const rangos: Obj[] = vistas.flatMap((v) => [v, v.extensions?.EXT_meshopt_compression, v.extensions?.KHR_meshopt_compression]).filter((r) => r && (r.buffer ?? 0) === 0);
  const alfa = conTransparencia(json), motivos = new Set<string>(), copias: CopiasGlb["copias"] = [];
  try {
    for (const px of PX_GLB) {
      const cambios = new Map<Obj, Uint8Array>(); // view of a picture -> its smaller bytes
      for (const [i, img] of imagenes.entries()) {
        const v = vistas[img.bufferView], ini = v?.byteOffset ?? 0, fin = ini + (v?.byteLength ?? 0);
        if (!v || (v.buffer ?? 0) !== 0) { motivos.add("una imagen no va dentro del fichero"); continue; }
        const b = bin.subarray(ini, fin), tipo = MIME[img.mimeType];
        if (!tipo) { motivos.add(`una imagen ${String(img.mimeType).slice(0, 40)} se queda como viene`); continue; }
        const m = medidasImagen(tipo, b);
        if (!m) { motivos.add("no sé cuánto mide una imagen"); continue; }
        if (Math.max(m.ancho, m.alto) <= px) continue;
        if (cambios.has(v) || rangos.some((r) => r !== v && (r.byteOffset ?? 0) < fin && (r.byteOffset ?? 0) + r.byteLength > ini)) {
          if (!cambios.has(v)) motivos.add("una imagen comparte sus bytes con otros datos");
          continue;
        }
        const clave = `${createHash("sha256").update(b).digest("hex")}:${px}:${alfa.has(i)}`;
        let r = hechas.get(clave);
        if (r === undefined) { r = await codificadorTextura(b, tipo, px, alfa.has(i)); hechas.set(clave, r); }
        if (typeof r === "string") motivos.add(r); else cambios.set(v, r);
      }
      if (!cambios.size) continue;
      // the pictures' ranges get their new bytes; what follows moves by a multiple of 8, so every alignment holds
      const trozos: Uint8Array[] = [], saltos: { desde: number; d: number }[] = [];
      let hecho = 0, delta = 0;
      for (const [v, nuevo] of [...cambios].sort((a, b) => (a[0].byteOffset ?? 0) - (b[0].byteOffset ?? 0))) {
        const ini = v.byteOffset ?? 0, fin = ini + v.byteLength, hueco = nuevo.length + ((((v.byteLength - nuevo.length) % 8) + 8) % 8);
        const t = new Uint8Array(hueco); t.set(nuevo);
        trozos.push(bin.subarray(hecho, ini), t); hecho = fin;
        delta += hueco - v.byteLength; saltos.push({ desde: fin, d: delta });
      }
      trozos.push(bin.subarray(hecho));
      const copia = structuredClone(json);
      const movidos: Obj[] = (copia.bufferViews as Obj[]).flatMap((v) => [v, v.extensions?.EXT_meshopt_compression, v.extensions?.KHR_meshopt_compression]).filter((r) => r && (r.buffer ?? 0) === 0);
      for (const r of movidos) r.byteOffset = (r.byteOffset ?? 0) + (saltos.findLast((s) => s.desde <= (r.byteOffset ?? 0))?.d ?? 0);
      for (const [v, nuevo] of cambios) copia.bufferViews[vistas.indexOf(v)].byteLength = nuevo.length;
      const nuevoBin = new Uint8Array(Buffer.concat(trozos));
      copia.buffers[0].byteLength = nuevoBin.length;
      copias.push({ px, bytes: escribir(copia, nuevoBin) });
    }
  } catch (e) { return { copias: [], motivo: `no pude reducir sus texturas: ${String((e as Error)?.message ?? e).slice(0, 160)}` }; }
  return { copias, ...(motivos.size ? { motivo: [...motivos].join("; ") } : {}) };
}
