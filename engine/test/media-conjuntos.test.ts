import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bibliotecaPortable, grupoVideo } from "../apps/plaza/constructor-biblioteca.ts";
import { copiarConjunto, instalarConjuntos, prepararConjunto } from "../features/objetos/conjuntos.ts";
import type { Msg, ServerApi } from "../packages/feature/src/index.ts";

const source = { id:"screen", tipo:"video", ext:"mp4", modelo:"a".repeat(64), x:1,y:2,z:3,
  enlace:"https://example.invalid/private?token=omit", capture:"omit", cookies:"omit", nombre:"omit" };
const model = { ...source, id:"box", tipo:"modelo", ext:"glb", modelo:"b".repeat(64) };
const mirror = { ...source, id:"left", fuenteVideo:source.id, superficie:"malla", superficieDestino:model.id, superficieMalla:"Left" };
const sound = { ...source, id:"sound", tipo:"sonido", ext:"ogg", modelo:"c".repeat(64), emisorObjeto:mirror.id, emisorX:0.25 };

test("two copies remap attached sounds, mesh and video independently and omit unrelated sounds", () => {
  const set = grupoVideo(source,[source,mirror,model,sound,{ ...sound,id:"other",emisorObjeto:"elsewhere" }])!;
  assert.equal(set?.piezas.length,4);
  const draft = bibliotecaPortable([set,{ ...set,id:"second",desplazar:[2,0,0] }])!;
  assert.doesNotMatch(JSON.stringify(draft),/omit|private|capture|cookies/);
  const saved = new Map<string,Msg>(); let n = 0;
  const api = { log:assert.fail, store:new Map(), state:{keys:() => [...saved.keys()]}, activo:() => true } as unknown as ServerApi;
  instalarConjuntos(draft,api,new Map(),() => `o${++n}`,(id,v) => saved.set(id,v));
  assert.equal(saved.size,8);
  for (const i of [0,4]) {
    assert.equal(saved.get(`o${i+4}`)?.emisorObjeto,`o${i+2}`);
    assert.equal(saved.get(`o${i+4}`)?.emisorX,0.25);
    assert.equal(saved.get(`o${i+2}`)?.fuenteVideo,`o${i+1}`);
    assert.equal(saved.get(`o${i+2}`)?.superficieDestino,`o${i+3}`);
  }
  draft[1].piezas[0].valor.x = 8;
  assert.equal(draft[0].piezas[0].valor.x,1);
  assert.equal(source.x,1);
  assert.equal(copiarConjunto("bad",[sound,{ ...sound,id:mirror.id,emisorObjeto:"" }]),undefined);
});

test("distinct meshes on the same model are valid, duplicate assignments are not", () => {
  const right = { ...mirror,id:"right",superficieMalla:"Right" };
  assert.ok(copiarConjunto("both",[source,mirror,right,model]));
  assert.equal(copiarConjunto("both",[source,mirror,{ ...right,superficieMalla:"Left" },model]),undefined);
});

test("draft and installation enforce the same mesh label policy", () => {
  const set = copiarConjunto("one",[source,mirror,model])!;
  for (const label of ["", "   ", source.enlace]) {
    set.piezas[1].valor.superficieMalla = label;
    for (const install of [true,false]) assert.equal(!!prepararConjunto(set,install),false);
  }
});

test("offline export rejects cycles before emitting JSON and round-trips valid data through the inspector", () => {
  const dir = mkdtempSync(join(process.cwd(),".media-test-"));
  const file = join(dir,"objects.json");
  function run(rows: (Msg & { id:string })[]) {
    writeFileSync(file, JSON.stringify({ feature:"objetos", state:rows.map(value => [value.id,{ value }]) }));
    return spawnSync(process.execPath,["tools/exportar-conjunto.ts",file,"demo",...rows.map(r => r.id)],{encoding:"utf8"});
  }
  try {
    const invalid = run([{ ...source,fuenteVideo:mirror.id },mirror,model]);
    assert.equal(invalid.status,1); assert.equal(invalid.stdout,"");
    const valid = run([source,mirror,model,sound]);
    assert.equal(valid.status,0,valid.stderr); assert.doesNotMatch(valid.stdout,/omit|private|capture|cookies/);
    const parsed = JSON.parse(valid.stdout);
    assert.deepEqual(bibliotecaPortable(parsed),parsed);
    assert.equal(parsed[0].piezas[3].valor.emisorObjeto,"p1");
  } finally { unlinkSync(file); rmdirSync(dir); }
});
