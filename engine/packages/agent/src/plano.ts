// plano (A10-M2): a top-down map of what an AI perceives, rasterised on the CPU into a palette PNG (node:zlib, no GPU, no browser, no
// dependency). Pure: it gets positions and NUMBERS only — no name can reach the pixels — and the same input gives the same bytes.
// North is fixed: right = +x, down = +z (seen from above), the body in the centre.
import { crc32, deflateSync } from "node:zlib";

/** Side of the square image, in pixels. */
export const PLANO_LADO = 512;
const MARGEN = 16, MEDIO = PLANO_LADO / 2;

export type Marca = { n: number; tipo: "objeto" | "cosa" | "persona"; x: number; z: number };
type EntradaPlano = { yo: { x: number; z: number }; rumbo?: { x: number; z: number }; radio: number; marcas: readonly Marca[] };

// palette indices: ground, grid, ink (grid numbers, scale bar), body, object, thing, person
const FONDO = 0, REJILLA = 1, TINTA = 2, CUERPO = 3, OBJETO = 4, COSA = 5, PERSONA = 6;
const PALETA = [255, 255, 255, 222, 222, 222, 110, 110, 110, 0, 0, 0, 20, 140, 60, 220, 110, 0, 30, 80, 210];
const COLOR = { objeto: OBJETO, cosa: COSA, persona: PERSONA } as const;

// 3×5 font: one number per glyph, 15 bits, row by row from the top
const LETRAS: Record<string, number> = {
  "0": 0b111101101101111, "1": 0b010110010010111, "2": 0b111001111100111, "3": 0b111001111001111, "4": 0b101101111001001,
  "5": 0b111100111001111, "6": 0b111100111101111, "7": 0b111001001001001, "8": 0b111101111101111, "9": 0b111101111001111,
  "-": 0b000000111000000, "+": 0b000010111010000, m: 0b000000111111101, x: 0b000101010101000, z: 0b000111010100111,
};
const anchoDe = (t: string, k: number) => (t.length * 4 - 1) * k;

/** The map as PNG bytes. */
export function dibujarPlano(e: EntradaPlano): Buffer {
  const px = new Uint8Array(PLANO_LADO * PLANO_LADO); // FONDO
  const escala = (MEDIO - MARGEN) / e.radio; // pixels per metre
  const sx = (x: number) => Math.round(MEDIO + (x - e.yo.x) * escala), sy = (z: number) => Math.round(MEDIO + (z - e.yo.z) * escala);
  const punto = (x: number, y: number, c: number) => { if (x >= 0 && y >= 0 && x < PLANO_LADO && y < PLANO_LADO) px[y * PLANO_LADO + x] = c; };
  const caja = (x0: number, y0: number, w: number, h: number, c: number) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) punto(x, y, c); };
  const escribir = (t: string, x0: number, y0: number, k: number, c: number) => {
    [...t].forEach((l, i) => { const g = LETRAS[l]!; for (let b = 0; b < 15; b++) if (g & (1 << (14 - b))) caja(x0 + (i * 4 + (b % 3)) * k, y0 + Math.floor(b / 3) * k, k, k, c); });
  };

  // grid on whole multiples of 5 m (10 m when far), labelled with the WORLD coordinate, so a place can be read off the map
  const paso = e.radio > 20 ? 10 : 5;
  for (let v = Math.ceil((e.yo.x - e.radio) / paso) * paso; v <= e.yo.x + e.radio; v += paso) { caja(sx(v), 0, 1, PLANO_LADO, REJILLA); escribir(String(v), sx(v) + 2, 2, 2, TINTA); }
  for (let v = Math.ceil((e.yo.z - e.radio) / paso) * paso; v <= e.yo.z + e.radio; v += paso) { caja(0, sy(v), PLANO_LADO, 1, REJILLA); escribir(String(v), 2, sy(v) + 2, 2, TINTA); }
  escribir("+x", PLANO_LADO - anchoDe("+x", 3) - 3, MEDIO - 20, 3, TINTA);
  escribir("+z", MEDIO + 6, PLANO_LADO - 18, 3, TINTA);
  // scale bar: one grid step
  const barra = Math.round(paso * escala);
  caja(20, PLANO_LADO - 24, barra, 3, TINTA);
  caja(20, PLANO_LADO - 29, 2, 13, TINTA); caja(20 + barra - 2, PLANO_LADO - 29, 2, 13, TINTA);
  escribir(`${paso}m`, 20, PLANO_LADO - 44, 2, TINTA);

  // shapes: square = placed object, diamond = world thing, disc = person
  const R = 6;
  for (const m of e.marcas) {
    const cx = sx(m.x), cy = sy(m.z);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      if (m.tipo === "objeto" ? Math.max(Math.abs(x), Math.abs(y)) <= R - 1 : m.tipo === "cosa" ? Math.abs(x) + Math.abs(y) <= R + 1 : x * x + y * y <= R * R) punto(cx + x, cy + y, COLOR[m.tipo]);
    }
  }
  // the body: a triangle pointing where it faces
  const rx = e.rumbo?.x ?? 0, rz = e.rumbo?.z ?? 1, largo = Math.hypot(rx, rz) || 1, ux = rx / largo, uz = rz / largo;
  for (let y = -14; y <= 14; y++) for (let x = -14; x <= 14; x++) {
    const delante = x * ux + y * uz, lado = Math.abs(x * uz - y * ux);
    if (delante >= -7 && delante <= 12 && lado <= (12 - delante) * 0.45) punto(MEDIO + x, MEDIO + y, CUERPO);
  }

  // numbers, after every shape: each takes the first free place around its mark (else the first one)
  const tomados: [number, number, number, number][] = [[MEDIO - 12, MEDIO - 12, 24, 24], ...e.marcas.map((m): [number, number, number, number] => [sx(m.x) - R, sy(m.z) - R, 2 * R + 1, 2 * R + 1])];
  for (const m of e.marcas) {
    const t = String(m.n), w = anchoDe(t, 2), h = 10, cx = sx(m.x), cy = sy(m.z);
    const sitios: [number, number][] = [
      [cx + R + 3, cy - h / 2], [cx - R - 3 - w, cy - h / 2], [cx - (w >> 1), cy - R - 3 - h], [cx - (w >> 1), cy + R + 4],
      [cx + R + 1, cy - R - h], [cx - R - 1 - w, cy - R - h], [cx + R + 1, cy + R], [cx - R - 1 - w, cy + R],
    ];
    const libre = ([x, y]: [number, number]) => x >= 0 && y >= 0 && x + w <= PLANO_LADO && y + h <= PLANO_LADO
      && !tomados.some(([a, b, c, d]) => x < a + c + 1 && x + w + 1 > a && y < b + d + 1 && y + h + 1 > b);
    const [x, y] = sitios.find(libre) ?? sitios[0]!;
    tomados.push([x, y, w, h]);
    caja(x - 1, y - 1, w + 2, h + 2, FONDO);
    escribir(t, x, y, 2, COLOR[m.tipo]);
  }
  return png(px);
}

/** 8-bit palette PNG, no filter. */
function png(px: Uint8Array): Buffer {
  const trozo = (tipo: string, datos: Uint8Array) => {
    const b = Buffer.alloc(12 + datos.length);
    b.writeUInt32BE(datos.length, 0); b.write(tipo, 4, "latin1"); b.set(datos, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + datos.length)), 8 + datos.length);
    return b;
  };
  const cabeza = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 3, 0, 0, 0]);
  cabeza.writeUInt32BE(PLANO_LADO, 0); cabeza.writeUInt32BE(PLANO_LADO, 4);
  const filas = new Uint8Array((PLANO_LADO + 1) * PLANO_LADO);
  for (let y = 0; y < PLANO_LADO; y++) filas.set(px.subarray(y * PLANO_LADO, (y + 1) * PLANO_LADO), y * (PLANO_LADO + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo("IHDR", cabeza), trozo("PLTE", Uint8Array.from(PALETA)), trozo("IDAT", deflateSync(filas)), trozo("IEND", new Uint8Array(0))]);
}
