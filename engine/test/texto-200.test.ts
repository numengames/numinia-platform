// A08-M7: browser zoom allowed, and «Tamaño del texto» reaches every text declaration of the app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const APP = new URL("../apps/plaza/", import.meta.url);
const read = (f: string) => readFileSync(new URL(f, APP), "utf8");
// Not part of the interface (bench pages) or generated.
const SKIP = new Set(["crowd.html", "materia.html", "novedades-datos.ts"]);
// Fixed on purpose: a label inside a fixed-size control, where a bigger letter covers its icon (each has a spoken name).
const FIXED = [
  /^#barra-huecos \.bh kbd /, // key number on a 48 px slot
  /#(impulso|voltereta)-toque \.lbl /, // label inside a 56 px thumb button
];

test("the viewport lets the user zoom", () => {
  const meta = /<meta name="viewport" content="([^"]*)"/.exec(read("index.html"))![1]!;
  assert.doesNotMatch(meta, /user-scalable|maximum-scale/);
});

test("every px/rem letter size follows --escala-texto, but the listed exceptions", () => {
  const loose: string[] = [];
  for (const f of readdirSync(APP, { recursive: true }) as string[]) {
    if (!/\.(css|ts|html)$/.test(f) || SKIP.has(f) || /^(dist|public|node_modules)/.test(f)) continue;
    read(f).split("\n").forEach((line, i) => {
      for (const m of line.matchAll(/(?<![-\w])(?:font-size\s*:|font\s*:|fontSize\s*:\s*")([^;}"`]*(?:"[^"]*")?[^;}"`]*)/g)) {
        if (/\d(px|rem)\b/.test(m[1]!) && !m[1]!.includes("--escala-texto") && !FIXED.some((x) => x.test(line))) loose.push(`${f}:${i + 1} ${m[0].slice(0, 60)}`);
      }
    });
  }
  assert.deepEqual(loose, []);
});

test("a pinch over the world is the camera's, not the browser's", () => {
  assert.match(read("index.html"), /canvas \{[^}]*touch-action: none/);
  assert.match(read("movil.css"), /:is\([^)]*#accion[^)]*\) \{ touch-action: none; \}/);
});
