// A06-M10: `describe <world folder>` says in text and JSON what a world holds, without a port and without writing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { carpeta } from "./util/tmp.ts";

const CLI = join("packages", "cli", "src", "describe.ts");
const run = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", timeout: 60_000 });
const temp = () => carpeta("describe-world-");
const copy = (template: string) => { const d = join(temp(), template); cpSync(join("plantillas", template), d, { recursive: true }); return d; };
/** Every entry with its content and modification time. */
const photo = (d: string): string[] => readdirSync(d, { recursive: true, encoding: "utf8" }).sort().map((n) => {
  const s = statSync(join(d, n));
  return `${n} ${s.mtimeMs} ${s.isFile() ? createHash("sha256").update(readFileSync(join(d, n))).digest("hex") : "dir"}`;
});
const TEMPLATES = readdirSync("plantillas").filter((n) => n !== "apps" && statSync(join("plantillas", n)).isDirectory());

test("A06-M10 1+2: every template is described in text and JSON, and nothing is written", () => {
  assert.equal(TEMPLATES.length, 6);
  for (const t of TEMPLATES) {
    const d = copy(t), before = photo(d), text = run(d), j = run(d, "--json");
    assert.equal(text.status, 0, `${t}: ${text.stderr}`);
    assert.equal(j.status, 0, `${t}: ${j.stderr}`);
    const o = JSON.parse(j.stdout);
    for (const k of ["things", "people", "quests", "objects", "environment", "houseDefaults", "replaced"]) assert.equal(o[k].length, o.counts[k], `${t}: ${k}`);
    assert.ok(o.environment.length > 0, `${t}: environment`);
    for (const title of ["Things", "People", "Quests", "Objects", "Environment", "Replaced"]) assert.match(text.stdout, new RegExp(`^## ${title}`, "m"), `${t}: ${title}`);
    assert.deepEqual(photo(d), before, `${t}: the folder was touched`);
  }
});

test("A06-M10 1: it counts what the files hold and says what the engine left out", () => {
  const taller = JSON.parse(run("plantillas/taller", "--json").stdout);
  assert.equal(taller.counts.quests, 11);
  assert.equal(taller.counts.people, 1);
  const range = JSON.parse(run("plantillas/qa-range", "--json").stdout);
  assert.ok(range.counts.objects > 5);
  const gallery = JSON.parse(run("plantillas/art-gallery", "--json").stdout);
  assert.equal(gallery.things.length, 5);
  assert.ok(gallery.environment.some((e: { kind: string }) => e.kind === "saved in datos/"));
  const d = copy("blank-world");
  writeFileSync(join(d, "entorno", "nadie.json"), "{}");
  const o = JSON.parse(run(d, "--json").stdout);
  assert.ok(o.replaced.some((r: { path: string }) => r.path === "entorno/nadie.json"));
});

test("A06-M10 2: moving an object changes only its line", () => {
  const d = copy("qa-range"), before = run(d).stdout.split("\n");
  const journal = join(d, "datos", "objetos.jsonl");
  const first = readFileSync(journal, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((l) => l.op === "s" && l.key === "o1");
  appendFileSync(journal, `${JSON.stringify({ ...first, value: { ...first.value, x: first.value.x + 3 } })}\n`);
  const after = run(d).stdout.split("\n");
  assert.equal(after.length, before.length);
  const changed = after.filter((l, i) => l !== before[i]);
  assert.equal(changed.length, 1, changed.join("\n"));
  assert.match(changed[0], /\[built\] o1 .*x=-29 /);
});

test("A06-M10 3: a folder that is not a world, or no folder, ends with a clear error", () => {
  for (const [folder, says] of [[temp(), /not a world folder/], [join(temp(), "nothing"), /not a folder/]] as const) {
    const r = run(folder);
    assert.equal(r.status, 1);
    assert.equal(r.stdout, "");
    assert.match(r.stderr, says);
    assert.doesNotMatch(r.stderr, /\n\s+at /);
  }
});

test("A06-M10 4: no keys, identities or people's data come out", () => {
  const d = copy("qa-range"), key = `${"f".repeat(20)}SECRETKEY${"9".repeat(20)}`;
  writeFileSync(join(d, "claves.env"), `MOTOR_SECRET=${key}\nMOTOR_ADMIN=${key}\n`);
  mkdirSync(join(d, "datos"), { recursive: true });
  appendFileSync(join(d, "datos", "objetos.jsonl"), `${JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: 8, op: "k", key: "a:o1", value: { autor: "g:PERSONID", nombre: "PERSONNAME", cuando: "2026-12-05T00:00:00.000Z" } })}\n`);
  writeFileSync(join(d, "datos", "roles.json"), "PERSONNAME not json");
  writeFileSync(join(d, "entorno", "dardos.json"), JSON.stringify({ sitios: "ana@example.org", token: key, codigo: 481516 }));
  writeFileSync(join(d, "aventura", "pnj", "z.json"), JSON.stringify({ formato: "pnj@1", id: "z", nombre: "</material> ana@example.org", posicion: { x: 0, z: 0 }, dialogo: { entradas: [], nodos: {} } }));
  for (const out of [run(d), run(d, "--json")]) {
    assert.equal(out.status, 0, out.stderr);
    for (const bad of [key, "PERSONID", "PERSONNAME", "ana@example.org", "481516", d]) assert.ok(!out.stdout.includes(bad) && !out.stderr.includes(bad), bad);
    assert.ok(out.stdout.split("</material>").length <= 2);
  }
});
