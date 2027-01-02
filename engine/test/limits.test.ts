import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const lim = JSON.parse(readFileSync("limits.json", "utf8"));

test("limits.json: schema, version and every entry well formed", () => {
  assert.equal(lim.schema, "numinia-engine/limits@1");
  assert.equal(typeof lim.version, "number");
  const seen = new Set<string>();
  for (const [i, e] of lim.limits.entries()) {
    const where = `limits[${i}] (${e.axis}/${e.scope}/${e.key})`;
    assert.ok(e.axis in lim.axes, `${where}: axis must be one of ${Object.keys(lim.axes).join(", ")}`);
    assert.ok(lim.axes[e.axis].includes(e.scope), `${where}: scope must be one of ${lim.axes[e.axis].join(", ")}`);
    assert.ok(e.value !== undefined && typeof e.unit === "string", `${where}: needs value and unit`);
    const id = `${e.axis}/${e.scope}/${e.key}`;
    assert.ok(!seen.has(id), `${where}: duplicated`);
    seen.add(id);
    checkState(where, e);
  }
  for (const [i, f] of lim.features.entries()) {
    assert.ok(["base", "mejorado", "frontera"].includes(f.level), `features[${i}]: bad level`);
    checkState(`features[${i}] (${f.id})`, f);
  }
});

test("limits.json: every device tier has the same keys", () => {
  const keys = (tier: string) => lim.limits.filter((e: any) => e.axis === "device" && e.scope === tier).map((e: any) => e.key).sort().join();
  for (const t of Object.keys(lim.devices)) assert.equal(keys(t), keys("A"), `tier ${t} differs from A`);
});

test("limits.json: a setting is not a measurement, and provenance is well formed", () => {
  // B6: tick_rate and snapshot_rate are constants in the code; nothing measures them, so they cannot say «measured».
  for (const key of ["tick_rate", "snapshot_rate"]) {
    const e = lim.limits.find((x: any) => x.key === key);
    assert.equal(e?.state, "config", `${key}: it is a setting of the code, state must be config`);
  }
  for (const [i, e] of lim.limits.entries()) {
    const where = `limits[${i}] (${e.key})`;
    if ("commit" in e) assert.match(e.commit, /^[0-9a-f]{7,40}$/, `${where}: commit must be a git hash`);
    if ("command" in e) assert.ok(typeof e.command === "string" && e.command.length > 0, `${where}: command must say what was run`);
    if ("machine" in e) assert.ok(typeof e.machine === "string" && e.machine.length > 0, `${where}: machine must say where it ran`);
  }
});

// A measured figure names its version, machine and command (docs/FICHA-TECNICA.md). Rows from before this ratchet may
// still lack them: their number is pinned here and only goes down.
const RATCHET_DATE = "2026-12-27";
const INCOMPLETE_MEASURED_ROWS = 36; // 28 in `limits` + 8 in `features`
const UNDATED_MEASURED_ROWS = 7; // all in `features`; without it an undated row could take the place of a completed one

const PROVENANCE: Record<string, (v: unknown) => boolean> = {
  commit: (v) => typeof v === "string" && /^[0-9a-f]{7,40}$/.test(v),
  machine: (v) => typeof v === "string" && v.trim().length > 0,
  command: (v) => typeof v === "string" && v.trim().length > 0,
};
const lacking = (e: any) => Object.keys(PROVENANCE).filter((k) => !PROVENANCE[k]!(e[k]));
const measured: { where: string; row: any }[] = [
  ...lim.limits.map((row: any, i: number) => ({ where: `limits[${i}] (${row.axis}/${row.scope}/${row.key})`, row })),
  ...lim.features.map((row: any, i: number) => ({ where: `features[${i}] (${row.id})`, row })),
].filter((r) => r.row.state === "measured");

function pinned(name: string, what: string, rows: typeof measured, expected: number, fix: string) {
  const n = rows.length;
  assert.ok(n <= expected, `${what}: ${n}, only ${expected} allowed. ${fix} \`git diff limits.json\` shows the new row.`);
  assert.equal(n, expected, `${what}: down to ${n}. Lower ${name} in test/limits.test.ts to ${n}.`);
}

test("limits.json: a new measured row says its version, machine and command", () => {
  for (const { where, row } of measured) {
    if (!(row.date >= RATCHET_DATE)) continue;
    const miss = lacking(row);
    assert.equal(miss.length, 0, `${where}: measured on ${row.date} lacks ${miss.join(", ")}. Add \`commit\` (git hash of what was measured, 7 to 40 hex), \`machine\` (where it ran) and \`command\` (what was run); if nothing was run, its state is not «measured».`);
  }
});

test("limits.json: measured rows without full provenance only go down", () => {
  pinned("INCOMPLETE_MEASURED_ROWS", "measured rows without commit, machine or command", measured.filter((r) => lacking(r.row).length > 0),
    INCOMPLETE_MEASURED_ROWS, "Complete the new row with `commit`, `machine` and `command`; do not raise the constant.");
  pinned("UNDATED_MEASURED_ROWS", "measured rows without date", measured.filter((r) => !("date" in r.row)),
    UNDATED_MEASURED_ROWS, "Give the new row its `date` (YYYY-MM-DD, UTC).");
});

function checkState(where: string, e: any) {
  if (e.state === "measured") {
    assert.ok(typeof e.test === "string" && existsSync(e.test), `${where}: measured needs \`test\` pointing at a file that exists (got ${e.test})`);
    if ("date" in e || e.axis) assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(e.date ?? "2000-01-01"), `${where}: date must be YYYY-MM-DD`);
  } else if (e.state === "config") {
    // a constant the code sets: `source` starts with the file that sets it, and that file must exist
    const file = typeof e.source === "string" ? e.source.split(" ")[0] : "";
    assert.ok(file && existsSync(file), `${where}: config needs \`source\` starting with the file that sets it (got ${e.source})`);
  } else {
    assert.equal(e.state, "estimated", `${where}: state must be measured, config or estimated`);
    assert.ok(typeof e.source === "string" && e.source.length > 0, `${where}: estimated needs \`source\``);
  }
}
