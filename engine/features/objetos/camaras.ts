// World cameras are descriptions of local renders. No stream, device, URL or media permission.
export const CAMARAS = "camaras.json";
/** A camera fits in one event but not necessarily in one text field. Only the leading
 * name (40 UTF-16 units at most, even escaped under 512 bytes) can contain non-ASCII.
 * Count the overflow from the ASCII end so the name is never split or truncated. */
export function cameraFields(data: string) {
  const overflow = Math.max(0, new TextEncoder().encode(data).length - 512);
  const cut = data.length - overflow;
  return { datos: data.slice(0, cut), resto: data.slice(cut) };
}
const numero = (n: unknown, min: number, max: number) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
const punto = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(n => numero(n, -2000, 2000));
export function leerCamaras(v: unknown, log: (msg: string) => void): string[] {
  const error = (path: string) => { log(`${CAMARAS}${path}: expected up to four named cameras with positions and screens; see docs/extender/camaras.md`); return []; };
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > 4) return error("");
  const result: string[] = [];
  for (const [i, c] of v.entries()) {
    if (!c || typeof c.nombre !== "string" || !c.nombre.trim() || c.nombre.length > 40 || !punto(c.desde) || !punto(c.hacia) ||
        c.desde.every((n: number, j: number) => n === c.hacia[j]) || !numero(c.fov ?? 60, 20, 100) ||
        !Array.isArray(c.pantallas) || !c.pantallas.length || c.pantallas.length > 8) return error(`[${i}]`);
    const pantallas = [];
    for (const [j, s] of c.pantallas.entries()) {
      if (!s || !punto(s.en) || !numero(s.ancho, 0.1, 50) || !numero(s.giro ?? 0, -360, 360)) return error(`[${i}].pantallas[${j}]`);
      pantallas.push({ en: s.en, ancho: s.ancho, giro: s.giro ?? 0 });
    }
    const data = JSON.stringify({ nombre: c.nombre, desde: c.desde, hacia: c.hacia, fov: c.fov ?? 60, pantallas });
    if (new TextEncoder().encode(data).length > 1024) return error(`[${i}]`);
    result.push(data);
  }
  return result;
}
