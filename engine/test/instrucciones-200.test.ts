// Download instructions (LEEME.txt and the /mundo page) never promise a command or a file the zip does not carry.
import { test } from "node:test";
import assert from "node:assert/strict";
import { extrasDelZip } from "../packages/server/src/mundo-extras.ts";
import { extraEnIdioma, PAGINA, paginaEnIdioma } from "../packages/server/src/mundo-pagina.ts";

const commit = "0".repeat(40);
const noImage = { build: "0000000", commit, imagen: null };

const readme = (idioma: string) => {
  const extras = extrasDelZip(noImage);
  assert.deepEqual(extras.map((x) => x.nombre), ["LEEME.txt"]);
  return extraEnIdioma(extras[0].texto, idioma);
};

test("without an image, LEEME.txt promises no command and no missing file, in es and en", () => {
  for (const idioma of ["es", "en"]) assert.doesNotMatch(readme(idioma), /docker|podman|arrancar\.sh|compose|dos órdenes|two commands/);
});

test("without an image, the en LEEME.txt is wholly in English", () => {
  const text = readme("en");
  assert.match(text, /unzip it into a\nfolder of yours\. Use the same local engine version\.\n {2}\(this engine has no published image/);
  assert.doesNotMatch(text, /carpeta|versión|motor\./);
});

test("the /mundo page points to LEEME.txt and names no command, in es and en", () => {
  for (const idioma of ["es", "en"]) {
    const html = paginaEnIdioma(PAGINA("0000000", true, ""), idioma);
    assert.match(html, /LEEME\.txt/);
    assert.doesNotMatch(html, /docker|podman|arrancar\.sh|compose\.yml/);
  }
});
