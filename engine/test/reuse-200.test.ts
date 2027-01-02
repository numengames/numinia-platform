// The installer serves apps/plaza/public/** as www/**: www/ carries a licence map written with those real paths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { stageWeb } from "../tools/build-deploy.mjs";
import { carpeta } from "./util/tmp.ts";

const PUBLIC = "apps/plaza/public";
const files = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join("/")).sort();
const strings = (toml: string) => [...toml.matchAll(/"([^"]*)"/g)].map((m) => m[1]!);
const annotations = (toml: string) => toml.split(/^\[\[annotations\]\]$/m).slice(1).map((block) => {
  const value = (key: string) => strings(new RegExp(`^${key} = (\\[[^\\]]*\\]|"[^"]*")`, "m").exec(block)?.[1] ?? "");
  return { paths: value("path"), holders: value("SPDX-FileCopyrightText"), licence: value("SPDX-License-Identifier")[0]!, precedence: value("precedence")[0] };
});

// A stand-in for dist/plaza, no build: what vite copies verbatim plus one generated file.
const page = carpeta("reuse-200-page-"), www = join(carpeta("reuse-200-stage-"), "www");
cpSync(PUBLIC, page, { recursive: true });
writeFileSync(join(page, "index.html"), "<!doctype html>\n");
stageWeb(page, www);
const map = () => annotations(readFileSync(join(www, "REUSE.toml"), "utf8"));

test("www/REUSE.toml names every public file once, by its path in the distribution, and nothing else", () => {
  const named = map().flatMap((a) => a.paths);
  assert.deepEqual([...named].sort(), files(PUBLIC));
  for (const path of named) assert.ok(existsSync(join(www, path)), path);
});

test("each public file keeps the holders, licence and precedence of the source map", () => {
  const source = annotations(readFileSync("REUSE.toml", "utf8"));
  const expected = (file: string) => source.findLast((a) => a.paths.some((p) => p === "**" || p === `${PUBLIC}/${file}`
    || (p.startsWith(`${PUBLIC}/`) && p.endsWith("/**") && `${PUBLIC}/${file}`.startsWith(p.slice(0, -2)))))!;
  for (const { paths, ...got } of map()) for (const path of paths) {
    const { paths: _, ...want } = expected(path);
    assert.deepEqual(got, want, path);
  }
});

test("a page that lacks a public file is refused, so the map never names a file that does not ship", () => {
  const stale = carpeta("reuse-200-stale-");
  cpSync(PUBLIC, stale, { recursive: true });
  rmSync(join(stale, "manifest.webmanifest"));
  assert.throws(() => stageWeb(stale, join(carpeta("reuse-200-out-"), "www")), /manifest\.webmanifest.*--sin-construir/);
});

test("www/LICENSES holds exactly the texts its map names", () => {
  const ids = [...new Set(map().flatMap((a) => a.licence.split(/ (?:AND|OR) /)))].map((id) => `${id}.txt`).sort();
  assert.deepEqual(readdirSync(join(www, "LICENSES")).sort(), ids);
  for (const file of ids) assert.ok(readFileSync(join(www, "LICENSES", file)).equals(readFileSync(join("LICENSES", file))), file);
});
