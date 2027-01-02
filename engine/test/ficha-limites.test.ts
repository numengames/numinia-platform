// The figures of docs/FICHA-TECNICA.md that have a key in limits.json (the per-device table, the baked-crowd table and the
// page-weight row) must say what the file says. limits.json wins: a failure names the row and the key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// @ts-ignore plain .mjs tool
import { TOPE_GZ, META_GZ } from "../tools/tamano.mjs";

type Limit = { axis: string; scope: string; key: string; value: number | string };
const limits = JSON.parse(readFileSync("limits.json", "utf8")).limits as Limit[];
const lines = readFileSync("docs/FICHA-TECNICA.md", "utf8").split("\n");

function value(key: string, scope: string): number | string {
  const e = limits.find((l) => l.key === key && l.scope === scope);
  assert.ok(e, `limits.json has no ${key} for ${scope}`);
  return e.value;
}

const UNIT: Record<string, number> = { k: 1e3, M: 1e6 };
/** Numbers of a cell or a value: «300–500 k» -> [300000, 500000], «≥ 0,6» -> [0.6], «≤ 1.500» -> [1500]. A unit after a range covers both ends. */
function numbers(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/(\d[\d.]*(?:,\d+)?)(?:\s*[–-]\s*(\d[\d.]*(?:,\d+)?))?(?:\s*([kM])\b)?/g)) {
    for (const n of [m[1], m[2]]) if (n) out.push(Number(n.replace(/\.(?=\d{3})/g, "").replace(",", ".")) * (UNIT[m[3]] ?? 1));
  }
  return out;
}
/** A limits.json value writes its decimals with a point and no thousands separator. */
const inFile = (v: number | string): number[] => (typeof v === "number" ? [v] : (v.match(/\d+/g) ?? []).map(Number));

/** The cells of each row of the table whose header line starts with `header`, keyed by the first cell. */
function table(header: string): Map<string, string[]> {
  const at = lines.findIndex((l) => l.startsWith(header));
  assert.ok(at >= 0, `docs/FICHA-TECNICA.md: no table starting with «${header}»; if it changed, update this test`);
  const rows = new Map<string, string[]>();
  for (let i = at + 2; lines[i]?.startsWith("|"); i++) {
    const cells = lines[i].split("|").slice(1, -1).map((c) => c.trim());
    rows.set(cells[0], cells.slice(1));
  }
  return rows;
}

function row(rows: Map<string, string[]>, start: string): string[] {
  const found = [...rows].find(([name]) => name.startsWith(start));
  assert.ok(found, `docs/FICHA-TECNICA.md: row «${start}» is gone; if it was renamed, update this test`);
  return found[1];
}

/** Lights are words with numbers: the file writes «1 sol» and «, con sombras», the sheet «sol» and «+ sombras». */
const lights = (s: string): string => s.replace("1 sol", "sol").replace(", con ", " + ");
/** A cell of the device table as something comparable with the values of its keys. */
function cellOf(name: string, text: string): unknown {
  if (name === "Luces") return lights(text);
  if (name === "Figuras horneadas" && !/\d/.test(text)) return text;
  if (name === "Texturas") return numbers(text).map((n) => (/GB/.test(text) ? n * 1024 : n)); // the keys are in MB
  return numbers(text);
}
function expected(name: string, values: (number | string)[]): unknown {
  if (name === "Luces") return lights(String(values[0]));
  if (name === "Figuras horneadas" && !/\d/.test(String(values[0]))) return values[0];
  return values.flatMap(inFile);
}

const DEVICE_ROWS: [string, string[]][] = [
  ["Triángulos en pantalla", ["triangles_on_screen"]],
  ["Draw calls", ["draw_calls"]],
  ["Naturaleza entera", ["nature_draw_calls", "nature_triangles"]],
  ["Texturas", ["texture_memory"]],
  ["Luces", ["dynamic_lights"]],
  ["Avatares completos", ["full_avatars"]],
  ["Avatares VRM a la vez", ["vrm_avatars_cap"]],
  ["Figuras horneadas", ["baked_avatars"]],
  ["Anillos al pisar agua o caminos", ["reactive_rings", "reactive_grass_footprints"]],
  ["Fuentes de audio", ["audio_sources"]],
  ["Descarga por zona", ["zone_download"]],
  ["Hasta poder jugar", ["download_until_playable"]],
  ["fps objetivo", ["target_fps"]],
  ["Imagen en una sesión XR", ["xr_viewport_scale_min"]],
];

test("ficha: the per-device table says what limits.json says", () => {
  const rows = table("| | A · ");
  const wrong: string[] = [];
  for (const [name, keys] of DEVICE_ROWS) {
    const cells = row(rows, name);
    ["A", "B", "C", "D"].forEach((tier, i) => {
      const values = keys.map((k) => value(k, k === "xr_viewport_scale_min" ? "all" : tier));
      const got = cellOf(name, cells[i]), want = expected(name, values);
      if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`row «${name}», tier ${tier}: the sheet says «${cells[i]}», limits.json ${keys.join(" / ")} says ${values.join(" / ")}`);
    });
  }
  assert.deepEqual(wrong, [], `docs/FICHA-TECNICA.md differs from limits.json:\n${wrong.join("\n")}`);
  const unmapped = [...rows.keys()].filter((n) => !DEVICE_ROWS.some(([start]) => n.startsWith(start)));
  assert.deepEqual(unmapped, [], `new row in the per-device table: add it with its limits.json key to DEVICE_ROWS (${unmapped.join(", ")})`);
});

test("ficha: the baked-crowd table says what limits.json says", () => {
  const rows = table("| Dato | Escritorio | XR | Móvil |");
  const wrong: string[] = [];
  for (const [name, key] of [["Completos a la vez", "baked_crowd_full_avatars"], ["Horneados desde", "baked_crowd_from_m"], ["Horneados a la vez", "baked_crowd_max"]]) {
    const cells = row(rows, name);
    // The «Móvil» column covers tiers C and D.
    [["A", 0], ["B", 1], ["C", 2], ["D", 2]].forEach(([tier, i]) => {
      const cell = cells[i as number], v = value(key, tier as string);
      if (JSON.stringify(numbers(cell)) !== JSON.stringify(inFile(v))) wrong.push(`row «${name}», tier ${tier}: the sheet says «${cell}», limits.json ${key} says ${v}`);
    });
  }
  assert.deepEqual(wrong, [], `docs/FICHA-TECNICA.md differs from limits.json:\n${wrong.join("\n")}`);
});

test("ficha: the page-weight row quotes the caps in force", () => {
  const line = lines.find((l) => l.startsWith("| Lo que baja la página antes de dibujar |"));
  assert.ok(line, "docs/FICHA-TECNICA.md: the page-weight row is gone; if it was renamed, update this test");
  const caps: [RegExp, number, string][] = [
    [/y ([\d,.]+) kB brotli, `first_load_br_bytes`/, Number(value("first_load_br_bytes", "all")) / 1e3, "limits.json first_load_br_bytes (kB)"],
    [/([\d,.]+) MB gz, `TOPE_GZ`/, TOPE_GZ / 1e6, "tools/tamano.mjs TOPE_GZ (MB)"],
    [/meta D2 ([\d,.]+) kB/, META_GZ / 1e3, "tools/tamano.mjs META_GZ (kB)"],
  ];
  for (const [re, want, key] of caps) {
    const m = re.exec(line);
    assert.ok(m, `page-weight row: no figure for ${key} (/${re.source}/)`);
    assert.deepEqual(numbers(m[1]), [want], `page-weight row says «${m[1]}», ${key} says ${want}`);
  }
});
