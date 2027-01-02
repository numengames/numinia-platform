// presupuesto-glb: what a model costs to draw (triangles, largest texture side, texture memory), measured from the .glb
// itself when it is uploaded. Two steps: a warning (the file goes in) and, only far above, a refusal. It reads the JSON
// and the first bytes of each picture: no mesh and no pixel is decoded, so it takes no time from the tick.
// Only new uploads are measured (subidas.ts): what a world already has keeps loading. The numbers are in limits.json
// (keys upload_model_*, estimated) and test/presupuesto-glb.test.ts checks both agree.
import { comprobarGlb, medidasImagen } from "../../net/src/ficheros.ts";
import type { Medidas } from "../../net/src/ficheros.ts";

export const PRESUPUESTO = {
  triangulos: { aviso: 100_000, tope: 2_000_000 },
  texturaPx: { aviso: 2048, tope: 8192 },
  texturaMB: { aviso: 128, tope: 1024 },
} as const;

export type CosteModelo = { triangulos: number; texturaPx: number; texturaMB: number };
export type Texto = { es: string; en: string };
/** `rechazo` = over a hard cap (nothing is stored); `aviso` = it goes in, but it is heavy. */
export type Dictamen = { coste: CosteModelo; rechazo: Texto | null; aviso: Texto | null };

type Obj = Record<string, any>;
const lista = (v: unknown): Obj[] => (Array.isArray(v) ? v.map((x) => (typeof x === "object" && x !== null ? x : {})) : []);
const entero = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : 0);
/** An index comes from the file: only a whole number looks anything up (an object as a key would throw). */
const en = <T>(a: T[], i: unknown): T | undefined => (Number.isInteger(i) ? a[i as number] : undefined);
/** Enough for the header of a picture, even a JPEG that carries a long EXIF block first. */
const CABECERA = 256 * 1024;

function triangulos(json: Obj): number {
  const acc = lista(json.accessors), mallas = lista(json.meshes);
  const porMalla = mallas.map((m) => lista(m.primitives).reduce((n, p) => {
    const modo = p.mode ?? 4, v = entero(en(acc, p.indices ?? p.attributes?.POSITION)?.count);
    return n + (modo === 4 ? Math.floor(v / 3) : modo === 5 || modo === 6 ? Math.max(0, v - 2) : 0);
  }, 0));
  let total = 0; // a mesh is drawn once for every node that uses it (and once per instance)
  for (const n of lista(json.nodes)) {
    const copias = Object.values(n.extensions?.EXT_mesh_gpu_instancing?.attributes ?? {})[0];
    total += (en(porMalla, n.mesh) ?? 0) * (copias === undefined ? 1 : entero(en(acc, copias)?.count));
  }
  return total;
}

function medidas(b: Uint8Array): { m: Medidas; comprimida: boolean } | null {
  if (b.length >= 28 && b[0] === 0xab && b[1] === 0x4b && b[2] === 0x54 && b[3] === 0x58) { // KTX2: width and height at 20 and 24
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), ancho = dv.getUint32(20, true), alto = dv.getUint32(24, true);
    return ancho && alto ? { m: { ancho, alto }, comprimida: true } : null;
  }
  for (const tipo of ["png", "jpg", "webp"]) { const m = medidasImagen(tipo, b); if (m) return { m, comprimida: false }; }
  return null;
}

function texturas(json: Obj, bin: Uint8Array): { px: number; mb: number } {
  const vistas = lista(json.bufferViews), leidas = new Map<string, ReturnType<typeof medidas>>();
  let px = 0, bytes = 0;
  for (const img of lista(json.images)) {
    let r: ReturnType<typeof medidas> = null;
    const v = en(vistas, img.bufferView);
    if (v) {
      const ini = entero(v.byteOffset), largo = Math.min(entero(v.byteLength), CABECERA), clave = `${ini}:${largo}`;
      r = leidas.has(clave) ? leidas.get(clave)! : medidas(bin.subarray(ini, ini + largo));
      leidas.set(clave, r);
    } else if (typeof img.uri === "string" && img.uri.startsWith("data:")) {
      const coma = img.uri.indexOf(",");
      if (coma > 0) r = medidas(Buffer.from(img.uri.slice(coma + 1, coma + 1 + CABECERA), "base64"));
    } // a picture outside the file is not measured (the page does not fetch it either)
    if (!r) continue;
    px = Math.max(px, r.m.ancho, r.m.alto);
    // On the GPU: 4 bytes a pixel (1 if it stays compressed, KTX2), plus a third for the mipmaps.
    bytes += r.m.ancho * r.m.alto * (r.comprimida ? 1 : 4) * 4 / 3;
  }
  return { px, mb: Math.round(bytes / (1024 * 1024)) };
}

/** What this .glb (or .vrm) costs to draw; null when the file does not read (comprobarGlb says why). Never throws. */
export function medirModelo(b: Uint8Array): CosteModelo | null {
  const g = comprobarGlb(b);
  if (!g.ok) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), ini = 20 + dv.getUint32(12, true) + 8;
  const json = g.value.json as Obj, t = texturas(json, b.subarray(ini, ini + g.value.binBytes));
  return { triangulos: triangulos(json), texturaPx: t.px, texturaMB: t.mb };
}

type Regla = { clave: keyof CosteModelo; que: (tiene: number, cabe: number) => Texto };
const miles = (n: number, sep: string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
const REGLAS: Regla[] = [
  { clave: "triangulos", que: (t, c) => ({
    es: `tiene ${miles(t, ".")} triángulos y caben ${miles(c, ".")}: redúcelos (en tu editor 3D, «Decimate» o «Simplificar») y vuelve a exportarlo`,
    en: `it has ${miles(t, ",")} triangles and ${miles(c, ",")} fit: reduce them (“Decimate” or “Simplify” in your 3D editor) and export it again` }) },
  { clave: "texturaPx", que: (t, c) => ({
    es: `su textura mayor mide ${t} px de lado y caben ${c} px: reduce las imágenes y vuelve a exportarlo`,
    en: `its largest texture is ${t} px on a side and ${c} px fit: shrink the images and export it again` }) },
  { clave: "texturaMB", que: (t, c) => ({
    es: `sus texturas ocupan unos ${t} MB en la gráfica y caben ${c} MB: usa menos imágenes o más pequeñas`,
    en: `its textures take about ${t} MB of graphics memory and ${c} MB fit: use fewer or smaller images` }) },
];

/** The verdict on a model: refusal above a hard cap, warning above the comfortable one, each saying has, fits and how to fix. */
export function juzgarModelo(coste: CosteModelo): Dictamen {
  const pasa = (escalon: "aviso" | "tope") => REGLAS.filter((r) => coste[r.clave] > PRESUPUESTO[r.clave][escalon]).map((r) => r.que(coste[r.clave], PRESUPUESTO[r.clave][escalon]));
  const unir = (cabeza: Texto, partes: Texto[]): Texto => ({ es: `${cabeza.es}: ${partes.map((p) => p.es).join("; ")}.`, en: `${cabeza.en}: ${partes.map((p) => p.en).join("; ")}.` });
  const duro = pasa("tope"), blando = duro.length ? [] : pasa("aviso");
  return {
    coste,
    rechazo: duro.length ? unir({ es: "El modelo pesa demasiado", en: "The model is too heavy" }, duro) : null,
    aviso: blando.length ? unir({ es: "Ha entrado, pero es pesado y puede ir a tirones en un móvil", en: "It is in, but it is heavy and may stutter on a phone" }, blando) : null,
  };
}
