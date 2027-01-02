// Layer rule: every import is resolved to the file it reaches and judged by the folder it lands in. The rules live in
// tools/layers.json: which packages a package may import, which files of a package the others may reach, which outside
// libraries it may use, and the short list of
// exceptions (each with its reason; one that is no longer used is reported too).
// Usage: node tools/layers.mjs [root]   (exit 1 and a list of violations if any)
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { isBuiltin } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

// A small scanner rather than a pattern over the raw text: what a comment or a string says is not an import.
const TOKEN = /\s+|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|("(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?)|([\p{ID_Continue}$]+)|([\s\S])/uy;
const REGEX = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*/y;
const TEMPLATE = /(?:\\[\s\S]|\$(?!\{)|[^`\\$])*(`|\$\{)?/y;
const BEFORE_REGEX = /^(?:[^\p{ID_Continue}$)\]"'`]|return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await|instanceof)$/u;

function tokens(src) {
  const out = [], holes = []; // holes: open braces inside each `${ }` being read
  let at = 0, last = "";
  const template = () => { // from just after ` or the closing } of a hole
    TEMPLATE.lastIndex = at;
    const m = TEMPLATE.exec(src);
    at = TEMPLATE.lastIndex;
    const open = m[1] === "${";
    if (open) holes.push(0);
    last = open ? "{" : "`";
    return { text: m[0].slice(0, m[1] ? -m[1].length : undefined), open };
  };
  while (at < src.length) {
    if (src[at] === "/" && src[at + 1] !== "/" && src[at + 1] !== "*" && (last === "" || BEFORE_REGEX.test(last))) {
      REGEX.lastIndex = at;
      if (REGEX.test(src)) { at = REGEX.lastIndex; last = ")"; continue; }
    }
    TOKEN.lastIndex = at;
    const [, string, word, other] = TOKEN.exec(src);
    at = TOKEN.lastIndex;
    if (string) { out.push({ string: string.slice(1, -1) }); last = '"'; }
    else if (word) { out.push({ word }); last = word; }
    else if (other === "`") {
      const t = template();
      out.push({ string: t.open ? `${t.text}_` : t.text }); // `./dir/${x}` is judged by the folder it starts in
    } else if (other) {
      if (other === "}" && holes.length && holes.at(-1) === 0) { holes.pop(); template(); continue; }
      if (holes.length && (other === "{" || other === "}")) holes[holes.length - 1] += other === "{" ? 1 : -1;
      out.push({ punct: other }); last = other;
    }
  }
  return out;
}

/** The specifiers a source file imports: static, side-effect only, re-exports, import() and require(). */
function importsOf(src) {
  const t = tokens(src), found = [];
  for (let i = 0; i < t.length; i++) {
    const { word } = t[i];
    if (word !== "from" && word !== "import" && word !== "require") continue;
    if (t[i - 1]?.punct === "." && t[i - 2]?.punct !== ".") continue; // a method call, not the keyword
    if (word !== "require" && t[i + 1]?.string !== undefined) found.push(t[i + 1].string);
    else if (word !== "from" && t[i + 1]?.punct === "(" && t[i + 2]?.string !== undefined) found.push(t[i + 2].string);
  }
  return found;
}

function walk(dir, fn) {
  for (const f of readdirSync(dir)) {
    if (f === "node_modules" || f === "dist") continue;
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, fn);
    else if (/\.(ts|tsx|mts|cts|js|mjs|cjs)$/.test(f)) fn(p, readFileSync(p, "utf8"));
  }
}

/** `packages/<id>` or `features/<id>` for a file inside one; any other path stands for itself. */
const areaOf = (path) => path.match(/^(?:packages|features)\/[^/]+(?=\/)/)?.[0] ?? path;

export function checkLayers(root) {
  root = realpathSync(root);
  const rules = JSON.parse(readFileSync(join(root, "tools/layers.json"), "utf8"));
  const composition = rules._composition ?? [], shared = rules._shared ?? [];
  const externals = rules._externals ?? {}, exceptions = rules._exceptions ?? [];
  const surface = rules._public ?? {};
  const used = new Set(), reachedPublic = new Set(), violations = [];
  // Many files import the same ones, and realpathSync asks the disk about every folder on the way: once per path and run.
  const resolved = new Map();
  const realOf = (path) => {
    let real = resolved.get(path);
    if (real === undefined) resolved.set(path, (real = existsSync(path) ? realpathSync(path) : path));
    return real;
  };

  // An exception names one importer (a file, or a whole feature) and one target (a file, or a whole feature).
  const excepted = (file, target) => {
    const from = areaOf(file).startsWith("features/") ? [file, areaOf(file)] : [file];
    const to = areaOf(target).startsWith("features/") ? [target, areaOf(target)] : [target];
    const hit = exceptions.find((x) => from.includes(x.from) && to.includes(x.to));
    if (hit) used.add(hit);
    return !!hit;
  };

  const external = (spec, file, owner) => {
    // a .mjs inside apps/ is a build or bench script that Node runs; everything else there goes into a browser
    const key = owner === "apps" && file.endsWith(".mjs") ? "apps:node" : owner;
    const list = externals[key] ?? [];
    if (isBuiltin(spec) ? list.includes("node:") : list.some((e) => spec === e || spec.startsWith(`${e}/`))) return;
    violations.push(owner === "features"
      ? `${file}: features import nothing outside the repo ('${spec}'); ask the engine through packages/feature`
      : `${file}: '${key}' may not import the outside module '${spec}' (tools/layers.json "_externals")`);
  };

  const check = (path, src) => {
    const file = relative(root, path).split(sep).join("/");
    const inFeatures = file.startsWith("features/"), inApps = file.startsWith("apps/");
    const owner = inFeatures ? "features" : inApps ? "apps" : file.split("/")[1];
    const allowed = rules[owner] ?? [];
    for (const spec of importsOf(src)) {
      const clean = spec.replace(/[?#].*$/, "");
      if (!/^(\.\.?(\/|$)|\/)/.test(clean)) { external(spec, file, owner); continue; }
      const reached = realOf(clean.startsWith("/") ? join(root, clean) : resolve(dirname(path), clean));
      const target = relative(root, reached).split(sep).join("/");
      const [top, id] = target.split("/");
      if (top === "packages" && id) {
        // a page may also carry a reasoned exception to a package it is not allowed; packages and features may not
        if (id !== owner && !allowed.includes(id) && !(inApps && excepted(file, target))) violations.push(inFeatures
          ? `${file}: a feature may not import '${id}' (allowed: ${allowed.join(", ")})`
          : `${file}: '${owner}' may not import '${id}' (allowed: ${allowed.join(", ") || "nothing"})`);
        // a package listed in "_public" is reached from outside through its index or one of those files only
        else if (id !== owner && surface[id] && target !== `packages/${id}/src/index.ts`) {
          if (surface[id].includes(target)) reachedPublic.add(target);
          else violations.push(`${file}: '${target}' is internal to '${id}'; import what you need from packages/${id}/src/index.ts (export it there), or add the file to "_public" in tools/layers.json`);
        }
      } else if (top === "features") {
        if (inApps) continue; // a page puts the pieces together, like a composition root
        if (!inFeatures) {
          if (!composition.includes(file) && !excepted(file, target)) violations.push(`${file}: packages never import features/ (only the composition roots in tools/layers.json "_composition")`);
          // files right under features/ put the pieces together; a piece imports only itself and the shared helpers
        } else if (areaOf(file) !== file && areaOf(file) !== areaOf(target) && !shared.includes(target) && !excepted(file, target)) {
          violations.push(`${file}: a feature may not import another one ('${target}'); it needs a reasoned entry in tools/layers.json "_exceptions"`);
        }
      } else if (!(inApps && top === "apps" && id === file.split("/")[1]) && !excepted(file, target)) {
        violations.push(`${file}: may not import '${target}' (outside packages/ and features/ it needs a reasoned entry in tools/layers.json "_exceptions")`);
      }
    }
  };

  const pkgs = join(root, "packages");
  for (const pkg of readdirSync(pkgs)) {
    if (!rules[pkg]) { violations.push(`${pkg}: package not declared in tools/layers.json`); continue; }
    walk(join(pkgs, pkg), check);
  }
  for (const dir of ["features", "apps"]) if (existsSync(join(root, dir))) walk(join(root, dir), check);
  for (const path of Object.values(surface).flat()) {
    if (!reachedPublic.has(path)) violations.push(`tools/layers.json: unused "_public" file '${path}'; remove it`);
  }
  for (const x of exceptions) {
    if (!x.why) violations.push(`tools/layers.json: the exception '${x.from}' -> '${x.to}' has no "why"`);
    if (!used.has(x)) violations.push(`tools/layers.json: unused exception '${x.from}' -> '${x.to}'; remove it`);
  }
  return violations;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? join(fileURLToPath(import.meta.url), "../..");
  const v = checkLayers(root);
  if (v.length) { console.error(v.join("\n")); process.exit(1); }
  console.log("layers ok");
}
