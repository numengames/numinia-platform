// Diagnosis, kept as an executable record: two separate things that were reported as one.
// (A) the representation of YOUR OWN avatar (which model you wear and how the HUD/«Tú» say it) and
// (B) the page's support for catalogue portraits (the house renders /retratos/<id>-*.webp, a world's own thumbnail).
// Which concrete portraits exist, and who wears what by default, is the SPACE's data (its avatares.json, its files), not the engine's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { retratoDe, avatarQueLlevas, CON_RETRATO } from "../apps/plaza/tu-logica.ts";
import { avataresDelMundo, modelosDelMundo, idAvatarDe } from "../apps/plaza/catalogo-avatares.ts";
import { actual, tarjetasDe } from "../apps/plaza/avatar-tarjetas.ts";

const SHA = "a".repeat(64);

test("(B) portraits: any house id of the catalogue has one; an id the page does not know gets none (the silhouette is drawn, never a hole)", () => {
  assert.ok(CON_RETRATO.size > 0);
  for (const id of CON_RETRATO) assert.equal(retratoDe(id, "busto"), `/retratos/${id}-busto.webp`);
  assert.equal(retratoDe("shiro", "busto"), null, "a name the house catalogue lacks: no portrait path is invented");
  assert.equal(retratoDe(undefined, "cuerpo"), null);
});

test("(B) a world's own avatar reaches the picker with its own thumbnail field; the page trusts nothing it is told", () => {
  const l = avataresDelMundo("http://x", [{ id: "shiro", nombre: "Shiro", sha256: SHA, licencia: "CC0", miniatura: `${SHA}.webp` }, { id: "mal", nombre: "Mal", sha256: "zz", licencia: "CC0" }]);
  assert.equal(l.length, 1); assert.equal(l[0].miniatura, `http://x/a/${SHA}.webp`);
  assert.equal(avataresDelMundo("http://x", [{ id: "s", nombre: "S", sha256: SHA, licencia: "CC-BY-4.0" }]).length, 0, "CC BY without its credit is skipped");
});

test("(A) own avatar: the world's default names ONE house model; whoever chose nothing wears the per-entity default, and a choice index maps to that same list", () => {
  const modelos = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(modelosDelMundo(modelos, "b"), [{ id: "b" }]);
  assert.deepEqual(modelosDelMundo(modelos, "nope"), modelos, "an unknown default leaves the house mix");
  assert.equal(avatarQueLlevas(modelos, 2, 0)?.id, "c");
  assert.equal(avatarQueLlevas(modelos, undefined, 4)?.id, avatarQueLlevas(modelos, undefined, 4)?.id, "stable per entity");
  assert.equal(avatarQueLlevas(undefined, 0, 0), null);
  assert.ok(idAvatarDe(0) === null || typeof idAvatarDe(0) === "string");
});

test("(A) an uploaded or world avatar is a card of the picker but has no house id: its HUD portrait is the silhouette unless a thumbnail is given", () => {
  const casas = [{ id: "a", nombre: "A" }];
  const t = tarjetasDe(casas as never, 1, [{ id: "shiro", nombre: "Shiro", sha256: SHA, url: "u", miniatura: `http://x/a/${SHA}.webp`, licencia: "CC0", creditoUrl: null, credito: "" }]);
  assert.equal(t.length, 2); assert.equal(t[1].miniatura, `http://x/a/${SHA}.webp`, "the picker shows the world's thumbnail");
  assert.equal(actual({ tipo: "subido", sha: SHA }, 1, () => 0), `subido:${SHA}`);
  assert.equal(retratoDe("shiro", "busto"), null, "…but the HUD/«Tú» portraits are house renders only: a world avatar there gets the silhouette (data gap, not a bug of the engine)");
});
