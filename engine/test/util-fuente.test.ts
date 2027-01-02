import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";
import { codigo } from "./util/fuente.ts";
import { carpeta } from "./util/tmp.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
/** `codigo` of a throwaway file holding `text`. */
function of(text: string, name = "x.ts"): string {
  const file = join(carpeta("util-fuente-"), name);
  writeFileSync(file, text);
  return codigo(relative(root, file));
}

test("codigo drops line and block comments and keeps the lines", () => {
  assert.equal(of("// gone\nconst a = 1; // gone too\n/** gone\n * gone\n */\nconst b = a/* gone */+ a;\n"), "\nconst a = 1; \n\n\n\nconst b = a + a;\n");
});

test("codigo leaves what only looks like a comment inside strings, templates and regexes", () => {
  const kept = [
    `const url = "https://example.org/*x*/";`,
    `const single = '// not a comment';`,
    "const t = `a // ${url} /* b */ ${`in // ${single}`} // c`;",
    `const re = /\\/\\/.*$|[/*]/g, half = 4 / 2 / 1;`,
    `const quote = /["'\`]/;`,
  ].join("\n");
  assert.equal(of(kept), kept);
  assert.equal(of(`${kept} // tail`), `${kept} `);
  assert.equal(of("const t = `${1 /* gone */}`; /* gone */"), "const t = `${1  }`;  ");
});

test("codigo reads plain scripts and repository files", () => {
  assert.equal(of("export const a = 1; // gone\n", "x.mjs"), "export const a = 1; \n");
  const real = codigo("test/util/fuente.ts");
  assert.ok(real.includes("export function codigo"));
  assert.ok(!real.includes("compiler's own parser"));
  assert.equal(real.split("\n").length, readFileSync(join(root, "test/util/fuente.ts"), "utf8").split("\n").length);
});

test("codigo says what to do with a file it cannot strip", () => {
  assert.throws(() => codigo("README.md"), /read other files with readFileSync/);
});
