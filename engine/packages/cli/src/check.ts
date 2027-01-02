// cli: `node packages/cli/src/check.ts <folder> [--json]` (M23; a world folder is checked whole, see check-world.ts) — validates a folder: every .json parses, every `numinia-engine/<name>@<n>`
// manifest names files that exist (with the sha256 it states) and gives each a licence (or leaves it to a LICENCIAS.md), and every binary asset is covered by a
// licence (a manifest entry, or a LICENCIAS.md / LICENSES.md in its folder or above, or a CC0/CC-BY annotation in REUSE.toml). Exit 1 on any problem; one line per problem.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { explicarJson } from "../../core/src/index.ts";

/** `path` = the file, `at` = the place inside it ("" = the file as a whole). */
export type CheckIssue = { path: string; at: string; message: string };
export type CheckResult = { schema: "numinia-engine/check@1"; folder: string; files: number; manifests: number; assets: number; issues: CheckIssue[]; warnings: CheckIssue[] };

const ASSET = /\.(glb|gltf|vrm|vrma|opus|m4a|ogg|wav|mp3|png|jpe?g|webp|ktx2|hdr)$/i;
const LICENCE_OK = /^(CC0|CC-BY|propia|own)/i; // CC0 / CC-BY(-n.n) / our own work
const LICENCE_FILES = ["LICENCIAS.md", "LICENSES.md", "LICENCES.md", "LICENCE.md", "LICENSE.md"];
const SKIP = new Set(["node_modules", ".git"]);

/** Every file under `dir`; what cannot be read (a link to nothing, no permission) is told and skipped. */
function walk(dir: string, ilegible: (p: string, e: unknown) => void, out: string[] = []): string[] {
  let nombres: string[];
  try { nombres = readdirSync(dir).sort(); } catch (e) { ilegible(dir, e); return out; }
  for (const n of nombres) {
    if (SKIP.has(n)) continue;
    const p = join(dir, n);
    try { if (statSync(p).isDirectory()) walk(p, ilegible, out); else out.push(p); } catch (e) { ilegible(p, e); }
  }
  return out;
}

/** Every object under `v` that names a file (`fichero` or `file`), with the nearest licence above it (a variant inherits its sound's). */
function entries(v: unknown, lic: unknown, out: { file: string; sha?: string; lic: unknown }[] = []): typeof out {
  if (Array.isArray(v)) { for (const x of v) entries(x, lic, out); return out; }
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    const l = o.licencia ?? o.licence ?? o.license ?? lic;
    const f = o.fichero ?? o.file;
    if (typeof f === "string") out.push({ file: f, sha: typeof o.sha256 === "string" ? o.sha256 : undefined, lic: l });
    for (const x of Object.values(o)) if (x && typeof x === "object") entries(x, l, out);
  }
  return out;
}

/** The globs of REUSE.toml annotations whose licence is acceptable (assets of our own work are licensed there, not in LICENCIAS.md). */
function reuseGlobs(cwd: string): RegExp[] {
  const f = join(cwd, "REUSE.toml");
  if (!existsSync(f)) return [];
  const out: RegExp[] = [];
  for (const block of readFileSync(f, "utf8").split("[[annotations]]").slice(1)) {
    const lic = block.match(/SPDX-License-Identifier\s*=\s*"([^"]+)"/)?.[1];
    if (!lic || !LICENCE_OK.test(lic)) continue;
    const paths = block.match(/^path\s*=\s*(\[[^\]]*\]|"[^"]*")/m)?.[1] ?? "";
    for (const g of paths.match(/"([^"]+)"/g) ?? []) {
      const glob = g.slice(1, -1);
      if (glob === "**") continue;
      out.push(new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*")}$`));
    }
  }
  return out;
}

/** `world`: the folder is a world, whose own licence (aventura/LICENSE.md…) also covers what it uploaded (datos/activos/); what cannot be
 * read there is a warning (check-world.ts says whether the server starts without it). `licensed`: files something else already licenses. */
export function checkFolder(folder: string, cwd = process.cwd(), world = false, licensed: readonly string[] = []): CheckResult {
  const root = resolve(cwd, folder);
  const issues: CheckIssue[] = [], warnings: CheckIssue[] = [];
  const bad = (p: string, message: string) => issues.push({ path: relative(cwd, p) || ".", at: "", message });
  if (!existsSync(root) || !statSync(root).isDirectory()) { bad(root, "not a folder"); return { schema: "numinia-engine/check@1", folder, files: 0, manifests: 0, assets: 0, issues, warnings }; }
  const ilegible = (p: string, e: unknown) => (world ? warnings : issues).push({ path: relative(cwd, p) || ".", at: "", message: `cannot be read (${(e as NodeJS.ErrnoException)?.code ?? "error"})` });
  const files = walk(root, ilegible);
  const covered = new Set<string>(licensed); // absolute paths of assets that a manifest entry licenses
  let manifests = 0;
  for (const f of files.filter((x) => x.endsWith(".json"))) {
    let j: unknown;
    let texto: string;
    try { texto = readFileSync(f, "utf8"); } catch (e) { ilegible(f, e); continue; }
    try { j = JSON.parse(texto); } catch (e) { bad(f, `invalid JSON: ${explicarJson(texto, e)}`); continue; }
    const schema = (j as { schema?: unknown } | null)?.schema;
    if (schema === undefined) continue; // plain data: parsing is all we ask
    if (typeof schema !== "string" || !/^numinia-engine\/[a-z0-9-]+@\d+$/.test(schema)) { bad(f, `"schema" must look like numinia-engine/<name>@<version>, got ${JSON.stringify(schema)}`); continue; }
    manifests++;
    for (const e of entries(j, undefined)) {
      const abs = [resolve(cwd, e.file), resolve(dirname(f), e.file)].find(existsSync);
      if (!abs) { bad(f, `${e.file}: file not found`); continue; }
      if (e.sha) try { if (createHash("sha256").update(readFileSync(abs)).digest("hex") !== e.sha) bad(f, `${e.file}: sha256 does not match the file`); } catch (x) { ilegible(abs, x); }
      if (e.lic === undefined) continue; // no licence stated here: a LICENCIAS.md must cover the file (checked below)
      if (typeof e.lic !== "string" || !LICENCE_OK.test(e.lic)) bad(f, `${e.file}: licence ${JSON.stringify(e.lic)} (want CC0, CC-BY or propia)`);
      else covered.add(abs);
    }
  }
  const hasLicenceFile = (dir: string): boolean => { // a licence file in the asset's folder or any folder above, up to cwd
    for (let d = dir; ; d = dirname(d)) {
      if (LICENCE_FILES.some((n) => existsSync(join(d, n)))) return true;
      if (d === resolve(cwd) || d === dirname(d)) return false;
    }
  };
  const assets = files.filter((x) => ASSET.test(x));
  const reuse = reuseGlobs(cwd);
  const subido = (a: string): boolean => world && relative(root, a).startsWith(join("datos", "activos"));
  for (const a of assets) if (!covered.has(a) && !reuse.some((g) => g.test(relative(cwd, a))) && !hasLicenceFile(dirname(a)) && !(subido(a) && LICENCE_FILES.some((n) => existsSync(join(root, "aventura", n))))) bad(a, "no licence: add it to a manifest entry, a LICENCIAS.md or REUSE.toml");
  return { schema: "numinia-engine/check@1", folder, files: files.length, manifests, assets: assets.length, issues, warnings };
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
async function main(): Promise<void> {
  const json = process.argv.includes("--json"), folder = process.argv.slice(2).find((a) => a !== "--json");
  if (!folder) { console.error("usage: check.ts <folder> [--json]"); process.exit(2); }
  // a world folder (entorno/, aventura/, mundo.json) also goes through the server's readers, without the network
  const mundo = await import("./check-world.ts");
  if (mundo.isWorld(folder)) globalThis.fetch = () => Promise.reject(new Error("check: no network"));
  let r: CheckResult;
  try { r = mundo.isWorld(folder) ? await mundo.checkWorld(folder) : checkFolder(folder); } catch (e) { // never a stack trace: the fault is one more problem
    r = { schema: "numinia-engine/check@1", folder, files: 0, manifests: 0, assets: 0, issues: [{ path: ".", at: "", message: `the check could not finish: ${String((e as Error)?.message ?? e)}` }], warnings: [] };
  }
  const di = (i: CheckIssue) => `${i.path}: ${i.at ? `${i.at}: ` : ""}${i.message}`;
  if (!json) { for (const i of r.issues) console.error(di(i)); for (const i of r.warnings) console.error(`warning: ${di(i)}`); }
  if (mundo.isWorld(folder)) console.error(mundo.SIN_CUBRIR); // stderr: the JSON keeps its fixed shape
  process.stdout.write(`${JSON.stringify(json ? r : { ...r, issues: r.issues.length, warnings: r.warnings.length })}\n`, () => process.exit(r.issues.length ? 1 : 0));
}
if (isMain) void main(); // not awaited: check-world.ts imports this module back
