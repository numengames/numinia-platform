// Who may name the showcase (`globalThis.__numinia`): product modules get what they use handed in at mount, they never read it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const fuentes = ["apps", "packages", "features"].flatMap((d) => (readdirSync(join(raiz, d), { recursive: true }) as string[])
  .map((f) => `${d}/${f.replaceAll("\\", "/")}`).filter((f) => f.endsWith(".ts") && !f.includes("node_modules/") && !f.includes("/dist/")));

/** The file without its comments (a `//` right after a colon or a quote is part of a URL string, not a comment). */
const codigo = (f: string): string => readFileSync(join(raiz, f), "utf8")
  .replace(/^\s*\/\*[\s\S]*?\*\//gm, "").replace(/(?<![:"'`\\])\/\/.*$/gm, "");

test("only the showcase module names __numinia (plus one error message that tells a person where to look)", () => {
  assert.deepEqual(fuentes.filter((f) => codigo(f).includes("__numinia")).sort(),
    ["apps/plaza/escaparate-pruebas.ts", "packages/feature/src/ajustes.ts"]);
});

test("product modules only write to the showcase: none imports its reader", () => {
  const lectores = fuentes.filter((f) => /import\s*(type\s*)?\{[^}]*\bescaparate\b[^}]*\}\s*from\s*"[^"]*escaparate-pruebas\.ts"/.test(codigo(f)));
  assert.deepEqual(lectores, []);
});
