import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import { bibliotecaPortable, grupoVideo, vistasPortables } from "../apps/plaza/constructor-biblioteca.ts";
import { editorReglas, programasPortables } from "../apps/plaza/constructor-reglas.ts";
import { instalarConjuntos } from "../features/objetos/conjuntos.ts";
import { LISTAS, conectarListas, leerListas, type Reloj } from "../features/objetos/listas-video.ts";
import { ARCHIVO, leerMandos } from "../features/objetos/mandos-video.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import type { ServerApi, Msg } from "../packages/feature/src/index.ts";

const source = { id:"s", tipo:"video", ext:"mp4", modelo:"a".repeat(64), x:1, y:2, z:3, nombre:"omit", enlace:"omit", capture:"omit" };
const mirror = { ...source, id:"m", fuenteVideo:"s", superficie:"malla", superficieDestino:"mesh", superficieMalla:"Panel" };
const mesh = { ...source, id:"mesh", tipo:"modelo", ext:"glb", modelo:"b".repeat(64) };
const objects = [source,mirror,mesh];

test("set copies preserve internal links, drop unrelated data and apply offsets once on installation", () => {
  const set = grupoVideo(source, objects)!;
  assert.ok(set); assert.doesNotMatch(JSON.stringify(set), /omit/);
  assert.equal(grupoVideo(source, [source,mirror]), undefined);
  assert.equal(bibliotecaPortable([set,set]), undefined);
  const draft = bibliotecaPortable([set,{ ...set, id:"copy", desplazar:[4,0,0] }])!;
  const saved = new Map<string,Msg>(); let n = 0, available = false;
  const marks = new Map();
  const api = { log:() => {}, store:marks, state:{ keys:() => [...saved.keys()] }, activo:() => available } as unknown as ServerApi;
  const install = () => instalarConjuntos(draft,api,new Map(),() => `o${++n}`,(id,v) => saved.set(id,v));
  install(); assert.equal(marks.size,0); assert.equal(saved.size,0);
  available = true; install(); install(); assert.equal(saved.size,6);
  assert.equal(saved.get("o2")?.fuenteVideo,"o1"); assert.equal(saved.get("o5")?.fuenteVideo,"o4");
  assert.equal(saved.get("o5")?.superficieDestino,"o6"); assert.equal(saved.get("o4")?.x,5);
  assert.equal(draft[1].piezas[0].valor.x,1); assert.equal(mirror.fuenteVideo,"s");
});

test("camera drafts normalize screen defaults and reject bad views, unexpected labels and excess screens", () => {
  const screen = { en:[1,2,3], ancho:2, capture:true };
  const view = { nombre:"Cámara 1", desde:[0,1,2], hacia:[1,2,3], pantallas:[screen], token:"omit" };
  const clean = vistasPortables([view])!;
  assert.deepEqual(clean[0].pantallas,[{ en:screen.en, ancho:2, giro:0 }]);
  assert.equal(clean[0].fov,60); assert.doesNotMatch(JSON.stringify(clean),/omit|capture/);
  assert.equal(vistasPortables([{ ...view,nombre:"x://y" }]),undefined);
  assert.equal(vistasPortables([{ ...view,hacia:view.desde }]),undefined);
  assert.equal(vistasPortables([{ ...view,pantallas:Array(9).fill(screen) }]),undefined);
});

test("playlist drafts strip extra fields and the server still checks files and loops the shared clock", () => {
  const p = { archivo:source.modelo+".mp4", duracion:1000, token:"omit" };
  const q = { archivo:mesh.modelo+".webm", duracion:2000 };
  const program = { id:"s", pistas:[p,q], bucle:true };
  const log = () => {};
  assert.doesNotMatch(JSON.stringify(leerListas([program],log)), /omit/);
  assert.equal(leerListas([program,program],log),undefined);
  assert.equal(leerListas([{ ...program, pistas:[{ ...p, archivo:"x://y" }] }],log),undefined);
  assert.equal(leerListas([{ ...program, inicio:"2026-01-01T10:00:00" }],log),undefined);
  assert.equal(leerListas([program],log,() => false),undefined);
  assert.equal(programasPortables([{ ...program, inicio:"2026-02-30T12:00Z" }]),undefined);
  assert.equal(programasPortables([{ ...program, inicio:"2026-02-28T12:00Z" }])?.[0].inicio,"2026-02-28T12:00:00.000Z");
  let tick: (t:number) => void = () => assert.fail();
  const api = { log, activo:() => true, state:{ keys:() => ["s","m"], get:(k:string) => objects.find(o => o.id === k) },
    onTick:(fn:typeof tick) => { tick = fn; } } as unknown as ServerApi;
  const clocks = new Map<string,Reloj>();
  conectarListas([program],api,clocks,log);
  tick(20); assert.equal(clocks.get("s")?.archivo,p.archivo);
  tick(40); assert.equal(clocks.get("s")?.archivo,q.archivo);
  tick(80); assert.equal(clocks.get("s")?.archivo,p.archivo);
});

class ElementStub {
  tag: string; children: ElementStub[] = []; style = {}; textContent = ""; value = ""; disabled = false;
  onclick?: () => void; onchange?: () => Promise<void>; files?: File[];
  constructor(tag: string) { this.tag = tag; }
  get valueAsNumber() { return this.value ? Number(this.value) : NaN; }
  focus() {}
  append(...nodes: ElementStub[]) { this.children.push(...nodes.filter(n => n instanceof ElementStub)); }
  replaceChildren(...nodes: ElementStub[]) { this.children = nodes; }
  all(): ElementStub[] { return [this,...this.children.flatMap(n => n.all())]; }
  querySelector() { return this.all().find(n => n.tag === "input"); }
  click(label: string) { const b = this.all().find(n => n.textContent === label); assert.ok(b?.onclick && !b.disabled,label); b.onclick(); }
}

test("inspector forms create all four drafts and a rejected import preserves the existing rule", async () => {
  Object.assign(globalThis, { document:{ createElement:(tag:string) => new ElementStub(tag) } });
  fijarIdioma("en");
  const ui = editorReglas(() => source, () => objects) as unknown as ElementStub;
  const panels = ui.children.filter(n => n.tag === "details"); assert.equal(panels.length,4);
  for (const [i,panel] of panels.entries()) {
    panel.click("New");
    const inputs = panel.all().filter(n => n.tag === "input").slice(1);
    if (i === 0) inputs[1].value = "start";
    if (i === 1) inputs.at(-1)!.value = "1000";
    if (i === 2) inputs[0].value = "View";
    if (i === 3) inputs[0].value = "set";
    panel.click("Save to draft");
    assert.ok(panel.all().some(n => n.textContent === "Saved locally."),`panel ${i}`);
    panel.click("Edit"); panel.click("Cancel");
  }
  const rules = panels[0], file = rules.querySelector()!;
  file.files = [new File(["[{}]"],"rules.json")]; await file.onchange!();
  assert.ok(rules.all().some(n => n.textContent.includes("mandos-video.json[1].tipo")));
  rules.click("Copy"); rules.click("Save to draft");
  assert.ok(rules.all().some(n => n.textContent.includes("mandos-video.json[1].espera")));
  rules.all().filter(n => n.tag === "input")[3].value = "1";
  rules.click("Save to draft");
  assert.equal(rules.all().filter(n => n.textContent === "Edit").length,2);
  file.files = [new File([JSON.stringify([{ id:"s", tipo:"mision", evento:"end", accion:"parar" }])],"rules.json")];
  await file.onchange!();
  assert.equal(rules.all().filter(n => n.textContent === "Edit").length,3);
  fijarIdioma("es");
  const es = editorReglas(() => source, () => objects) as unknown as ElementStub;
  assert.equal(es.all().filter(n => n.textContent === "Crear").length,4);
});

test("sharing one set downloads only its sanitized row and failed imports preserve both drafts", async t => {
  t.mock.timers.enable({ apis:["setTimeout"] });
  const downloads = new Map<string,string>();
  Object.assign(globalThis, { document:{ createElement:(tag:string) => tag === "a" ? {
    href:"", download:"", click(this: HTMLAnchorElement) { downloads.set(this.download,this.href); },
  } : new ElementStub(tag) } });
  fijarIdioma("es");
  const panel = () => (editorReglas(() => source,() => objects) as unknown as ElementStub).children.at(-1)!;
  const library = panel();
  const add = async (target:ElementStub, text:string) => {
    const file = target.querySelector()!;
    file.files = [new File([text],"sets.json")]; await file.onchange!();
  };
  const original = grupoVideo(source,objects)!;
  const copy = { ...original,id:"copy",desplazar:[4,0,0],token:"omit" };
  await add(library,JSON.stringify([original,copy]));
  await add(library,JSON.stringify([{ ...copy,id:"third" },original]));
  library.click("Descargar set-copy.json");
  library.click("Descargar conjuntos.json");
  const text = await resolveObjectURL(downloads.get("set-copy.json")!)!.text();
  assert.doesNotMatch(text,/omit|token/);
  assert.deepEqual(JSON.parse(text),bibliotecaPortable([copy]));
  const full = await resolveObjectURL(downloads.get("conjuntos.json")!)!.text();
  assert.deepEqual(JSON.parse(full),bibliotecaPortable([original,copy]));
  fijarIdioma("en");
  const destination = panel(); await add(destination,text);
  assert.equal(destination.all().filter(n => n.textContent === "Edit").length,1);
  assert.ok(destination.all().some(n => n.textContent === "Download set-copy.json"));
  t.mock.timers.tick(30000);
  fijarIdioma("es");
});

test("both downloads check the latest links and round-trip through the engine readers", async t => {
  const downloads = new Map<string, Blob>();
  const blobs = new Map<string, Blob>();
  t.mock.method(URL, "createObjectURL", (blob: Blob) => {
    const url = `blob:${blobs.size}`; blobs.set(url, blob); return url;
  });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  Object.assign(globalThis, { document: { createElement: (tag: string) => tag === "a" ? {
    href: "", download: "", click(this: HTMLAnchorElement) { downloads.set(this.download, blobs.get(this.href)!); },
  } : new ElementStub(tag) } });
  fijarIdioma("es");
  let cycle = false;
  const ui = editorReglas(() => source, () => cycle ? [{ ...source, fuenteVideo: "m" }, mirror] : objects) as unknown as ElementStub;
  const [rules, lists] = ui.children.filter(n => n.tag === "details");
  async function append(panel: ElementStub, data: unknown) {
    const input = panel.querySelector()!;
    input.files = [new File([JSON.stringify([data])], "draft.json")];
    await input.onchange!();
  }
  const rule = { tipo: "mision", evento: "s", id: "s", accion: "play" };
  const track = { archivo: source.modelo + ".mp4", duracion: 1000 };
  const playlist = { id: "s", inicio: "2028-02-29T10:00Z", pistas: [track] };
  await append(rules, rule);
  await append(rules, { ...rule, espera: 0, accion: "parar" });
  assert.ok(rules.all().some(n => n.textContent.includes("Misma señal")));
  await append(lists, { ...playlist, pistas: [track, { ...track, duracion: 1 }] });
  assert.ok(lists.all().some(n => n.textContent.includes("listas-video.json[0].pistas[1].duracion")));
  await append(lists, playlist);
  lists.click("Editar"); rules.click(`Descargar ${ARCHIVO}`);
  assert.ok(rules.all().some(n => n.textContent.includes("Termine de editar")));
  lists.click("Cancelar"); ui.click("Comprobar configuración local");
  assert.ok(ui.all().some(n => n.textContent.includes("Vínculos comprobados")));
  cycle = true; lists.click(`Descargar ${LISTAS}`);
  assert.ok(lists.all().some(n => n.textContent.includes("mandos-video.json[0].id")));
  assert.equal(blobs.size, 0);
  cycle = false; rules.click(`Descargar ${ARCHIVO}`); lists.click(`Descargar ${LISTAS}`);
  assert.deepEqual(leerMandos(JSON.parse(await downloads.get(ARCHIVO)!.text()), assert.fail), [rule]);
  assert.deepEqual(leerListas(JSON.parse(await downloads.get(LISTAS)!.text()), assert.fail, (hash, ext) => hash === source.modelo && ext === "mp4"),
    [{ ...playlist, inicio: "2028-02-29T10:00:00.000Z", bucle: false }]);
});
