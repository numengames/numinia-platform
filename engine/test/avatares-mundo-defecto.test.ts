// A world may name ONE of its own avatars as the default (entorno/avatares.json `porDefecto: true`): additive, optional, a saved choice always wins.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { leerAvataresMundo, ESQUEMA_AVATARES_MUNDO } from "../packages/server/src/avatares-mundo.ts";
import { avataresDelMundo as paraLaPagina } from "../apps/plaza/catalogo-avatares.ts";
import { montarAvatar } from "../apps/plaza/avatar.ts";

const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const J = (o: Record<string, unknown>[]) => ({ schema: ESQUEMA_AVATARES_MUNDO, avatares: o });

/** The smallest CC0 .vrm the reader accepts (a GLB with only its JSON chunk). */
function vrm(titulo: string): Uint8Array {
  const json = { asset: { version: "2.0" }, accessors: [{ count: 36 }, { count: 3 }], meshes: [{ primitives: [{ attributes: { POSITION: 1 }, indices: 0 }] }],
    extensions: { VRM: { meta: { title: titulo, author: "test", licenseName: "CC0", commercialUssageName: "Allow", otherLicenseUrl: "" }, humanoid: { humanBones: [{ bone: "hips", node: 0 }] } } } };
  const t = new TextEncoder().encode(JSON.stringify(json)), cuerpo = new Uint8Array(Math.ceil(t.length / 4) * 4).fill(0x20); cuerpo.set(t);
  const out = new Uint8Array(20 + cuerpo.length), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true); dv.setUint32(12, cuerpo.length, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(cuerpo, 20);
  return out;
}
const FICHEROS = new Map(["a", "b", "c"].map((id) => [id, vrm(id)] as const));
const archivo = (h: string, ext: string) => { const b = ext === "vrm" ? [...FICHEROS.values()].find((x) => sha(x) === h) : undefined; return b ? { bytes: b.length, leer: () => b } : null; };
const fila = (id: string, extra: Record<string, unknown> = {}) => ({ id, nombre: id, sha256: sha(FICHEROS.get(id)!), licencia: "CC0", ...extra });

test("server: one default is kept; a second one and a non-boolean are reported and ignored, their avatars stay; no mark = the list of always", () => {
  const r = leerAvataresMundo(J([fila("a", { porDefecto: "si" }), fila("b", { porDefecto: true }), fila("c", { porDefecto: true })]), archivo);
  assert.deepEqual(r.lista.map((x) => [x.id, x.porDefecto]), [["a", undefined], ["b", true], ["c", undefined]]);
  assert.deepEqual(r.problemas.map((p) => p.path.replace(/^.*(avatares\[)/, "$1")), ["avatares[0].porDefecto", "avatares[2].porDefecto"]);
  const sin = leerAvataresMundo(J([fila("a"), fila("b", { porDefecto: false })]), archivo);
  assert.deepEqual(sin.problemas, []);
  assert.ok(sin.lista.every((x) => !("porDefecto" in x)));
});

test("page: what /status says is read the same way; only the first mark counts", () => {
  const l = paraLaPagina("http://h", [fila("a"), fila("b", { porDefecto: true }), fila("c", { porDefecto: true })]);
  assert.deepEqual(l.map((a) => a.porDefecto === true), [false, true, false]);
  assert.ok(paraLaPagina("http://h", [fila("a")]).every((a) => !("porDefecto" in a)));
});

function pagina(marcado: boolean) {
  const modelos = [{ id: "uno", nombre: "Uno", url: "/1.vrm" }, { id: "dos", nombre: "Dos", url: "/2.vrm" }], estado = new Map<string, Record<string, unknown>>();
  const av = montarAvatar({ session: { entity: 7, features: { send: () => ({ ok: true }), stateOf: () => estado } }, catalogo: { modelos } as never, origen: "http://h", billete: () => null,
    delMundo: paraLaPagina("http://h", [fila("a"), fila("b", marcado ? { porDefecto: true } : {})]) } as never);
  return { av, modelos, estado };
}

test("page: whoever chose nothing wears the world's default, on every screen; a saved choice and an AI's body win", () => {
  const { av, modelos, estado } = pagina(true), url = `http://h/a/${sha(FICHEROS.get("b")!)}.vrm`;
  assert.equal(modelos[av.eleccion("yo")!].url, url, "you");
  assert.equal(modelos[av.eleccion(9)!].url, url, "somebody else");
  assert.equal(av.llevas(), `subido:${sha(FICHEROS.get("b")!)}`, "the chooser marks its card");
  assert.equal(av.deQuien(9), null, "no house portrait for it");
  estado.set("7", { tipo: "casa", modelo: 1, sha: "", ext: "" }); estado.set("9", { tipo: "casa", modelo: 0, sha: "", ext: "" });
  assert.equal(av.eleccion("yo"), 1, "a saved choice wins");
  assert.equal(av.eleccion(9), 0, "an AI has its body in the state, always");
  assert.equal(av.deQuien(9)!.id, "uno");
  assert.equal(modelos.length, 3, "loaded once");
});

test("page: with no mark nothing changes", () => {
  const { av, modelos } = pagina(false);
  assert.equal(av.eleccion("yo"), undefined);
  assert.equal(av.eleccion(9), undefined);
  assert.ok(av.deQuien(9));
  assert.equal(modelos.length, 2);
});
