import { fx } from "./index.ts";

// Shared by motion, prediction and server notices. Only decode when the profile changes.
// Row zero has no rectangle: its first two slots are skip masks, one bit per active
// rectangle in file order. Old rows have zero masks and supply both values.
export function decodeLawZones(text: string): Int32Array | null {
  if (!text) return null;
  const rows = text.split(";");
  if (rows.length > 9) return null;
  const table = new Int32Array(rows.length * 6);
  for (const [i, row] of rows.entries()) {
    const fields = row.split(",").map(Number);
    const [x, z, w, h, gravity, pace] = fields;
    if (fields.length !== 6 || !fields.every(Number.isSafeInteger) || gravity < 100 || gravity > 5000 || pace < 25 || pace > 200) return null;
    if (i === 0) {
      if (x < 0 || x > 255 || z < 0 || z > 255) return null;
      table[0] = x; table[1] = z;
    } else {
      if (Math.abs(x) > 200000 || Math.abs(z) > 200000 || w < 10 || w > 200000 || h < 10 || h > 200000) return null;
      table.set([fx((x - w / 2) / 100), fx((z - h / 2) / 100), fx((x + w / 2) / 100), fx((z + h / 2) / 100)], i * 6);
    }
    table[i * 6 + 4] = fx(gravity / 40000);
    table[i * 6 + 5] = fx(pace / 100);
  }
  return table;
}

// Q16.16, inclusive boundaries. Return the winning row offset, or the global row.
export function lawOffset(table: Int32Array, x: number, z: number, law: 0 | 1): number {
  const skip = table[law];
  for (let i = 6, bit = 1; i < table.length; i += 6, bit <<= 1) {
    if (!(skip & bit) && x >= table[i] && z >= table[i + 1] && x <= table[i + 2] && z <= table[i + 3]) return i;
  }
  return 0;
}
