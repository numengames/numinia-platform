// video screens: the providers (one file each), the world's file, the server (near → the one address, never one a page made
// up), the switch, and the page's half (a slab or poster at rest, a local file played as a plane, one at a time, tier C/D).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { PlacedObject } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import { video } from "../features/video/feature.ts";
import { leerVideos } from "../features/video/esquema.ts";
import { PROVEEDORES, proveedor } from "../features/video/proveedores/index.ts";
import { conPadre } from "../features/video/proveedores/twitch.ts";
import { crearCliente } from "../features/video/client.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const SHA = "a".repeat(64), POSTER = `${"c".repeat(64)}.png`;
const ARCHIVO = {
  schema: "numinia-engine/videos@1", activa: true, hosts: ["example.org"],
  pantallas: [
    { id: "screen-1", titulo: { es: "Pantalla uno", en: "Screen one" }, proveedor: "local", ref: `${SHA}.mp4`, x: 0, z: 0 },
    { id: "screen-2", titulo: "Pantalla dos", proveedor: "youtube", ref: "dQw4w9WgXcQ", poster: POSTER, x: 20, z: 0, alcance_m: 4 },
    { id: "screen-3", titulo: "Canal", proveedor: "twitch", ref: "some_channel", x: 40, z: 0 },
    { id: "screen-4", titulo: "Enlace", proveedor: "enlace", ref: "https://example.org/video", x: 60, z: 0 },
  ],
};

test("video: the declaration is valid and every provider is in the registry, one per id", () => {
  assert.deepEqual(video.issues, []);
  assert.deepEqual(PROVEEDORES.map((p) => p.id), ["local", "youtube", "twitch", "enlace"]);
  assert.deepEqual(PROVEEDORES.map((p) => p.modo), ["textura", "panel", "panel", "fuera"]);
});

test("video: references are checked by their provider; hosts are checked against the world's list", () => {
  const ctx = { hosts: ["example.org"] };
  const ok = (id: string, ref: string) => proveedor(id)!.validarRef(ref, ctx);
  assert.equal(ok("local", `${SHA}.mp4`), ""); assert.equal(ok("local", `${SHA}.webm`), "");
  for (const mal of ["clip.mp4", `${SHA}.mkv`, `../${SHA}.mp4`, `${SHA}.mp4/x`]) assert.notEqual(ok("local", mal), "", mal);
  assert.equal(ok("youtube", "dQw4w9WgXcQ"), ""); assert.notEqual(ok("youtube", "dQw4w9WgXc"), ""); assert.notEqual(ok("youtube", "https://youtu.be/dQw4w9WgXcQ"), "");
  assert.equal(ok("twitch", "some_channel"), ""); assert.notEqual(ok("twitch", "ab"), ""); assert.notEqual(ok("twitch", "a b c d"), "");
  assert.equal(ok("enlace", "https://example.org/v"), ""); assert.equal(ok("enlace", "https://sub.example.org/v"), "");
  assert.match(ok("enlace", "https://other.net/v"), /no está en la lista/);
  assert.notEqual(ok("enlace", "http://example.org/v"), ""); assert.notEqual(ok("enlace", "https://user:pw@example.org/v"), ""); assert.notEqual(ok("enlace", "javascript:alert(1)"), "");
  assert.equal(proveedor("youtube")!.urlReproductor("dQw4w9WgXcQ").startsWith("https://www.youtube-nocookie.com/embed/"), true, "the privacy-enhanced host");
  assert.equal(proveedor("local")!.urlReproductor(`${SHA}.mp4`), `/a/${SHA}.mp4`, "same origin");
  const t = proveedor("twitch")!.urlReproductor("Some_Channel");
  assert.equal(conPadre(t, "play.example.net"), `${t}&parent=play.example.net`);
  assert.equal(conPadre(t, "evil.com/x"), "", "a host that is not a hostname loads nothing");
});

test("video: videos.json — each wrong screen is left out with its reason and the rest is used; no file = off", () => {
  assert.equal(leerVideos(undefined).activa, false);
  const r = leerVideos(ARCHIVO, "en");
  assert.equal(r.activa, true); assert.deepEqual(r.problemas, []);
  assert.deepEqual(r.pantallas.map((p) => [p.id, p.titulo, p.alcance]), [["screen-1", "Screen one", 6], ["screen-2", "Pantalla dos", 4], ["screen-3", "Canal", 6], ["screen-4", "Enlace", 6]]);
  const mal = leerVideos({ pantallas: [{ id: "A", titulo: "x", proveedor: "local", ref: "x", x: 0, z: 0 }, { id: "ok", titulo: "x", proveedor: "vimeo", ref: "x", x: 0, z: 0 }, { id: "ok2", titulo: "x", proveedor: "youtube", ref: "short", x: 0, z: 0 }, { id: "ok3", titulo: "x", proveedor: "enlace", ref: "https://nope.org/", x: 0, z: 0 }, { id: "ok4", titulo: "x", proveedor: "youtube", ref: "dQw4w9WgXcQ", poster: "me.png", x: 0, z: 0 }, { id: "fine", titulo: "x", proveedor: "youtube", ref: "dQw4w9WgXcQ", x: 0, z: 0 }] });
  assert.deepEqual(mal.pantallas.map((p) => p.id), ["fine"]);
  assert.deepEqual(mal.problemas.map((p) => p.path), ["videos.pantallas[0].id", "videos.pantallas[1].proveedor", "videos.pantallas[2].ref", "videos.pantallas[3].ref", "videos.pantallas[4].poster"]);
  assert.equal(leerVideos({ activa: false, pantallas: ARCHIVO.pantallas }).activa, false);
});

type Archivos = Map<string, unknown>;
function mundo(n: number, archivos: Archivos = new Map(), idioma?: string) {
  const log: string[] = [];
  let gm = -1;
  const io = (f: string) => archivos.get(f);
  const escribir = (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); };
  const partes = conMundo(funciones.filter((p) => p.feature.id === "video"), io, (l) => log.push(l), escribir, { idioma });
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: partes.filter((p) => p.feature.id === "video"), log: (l) => log.push(l), identitySign: sign, puede: (_w, accion, e) => accion === "dirigir" && e === gm });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), cli = crearCliente(), puesto = new Map<string, PlacedObject | null>();
    const s = new ClientSession(t, { identity: keeper(), features: [cli.part], view: { label() {}, bounce() {}, tag() {}, place: (k: string, o: PlacedObject | null) => { puesto.set(k, o); } } });
    return { t, s, v: cli.video, puesto };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  pump(4);
  gm = pages[0].s.entity;
  return { inst, pages, pump, place, log, archivos };
}

test("video: no file = off — no screen, nothing drawn, `abrir` says how it is turned on", () => {
  const W = mundo(1), [a] = W.pages;
  assert.equal(a.v.activa(), false); assert.equal(a.v.pantallas().length, 0); assert.equal(a.puesto.size, 0);
  a.v.abrir("screen-1"); W.pump(2);
  assert.match(a.v.estado.ultimoRechazo, /apagadas/);
});

test("video: `abrir` near a screen gives the one address, by provider; far away it is refused; nothing is invented by the page", () => {
  const W = mundo(1, new Map([["videos.json", ARCHIVO]])), [a] = W.pages;
  const e = a.s.entity;
  assert.equal(a.v.activa(), true);
  assert.deepEqual(a.v.pantallas().map((p) => p.id), ["screen-1", "screen-2", "screen-3", "screen-4"]);
  assert.equal(a.s.features.cards().find((c) => c.feature === "video")?.role, "pantalla", "screen readers and agents read the card");
  W.place(e, 100, 0); W.pump(2);
  a.v.abrir("screen-1"); W.pump(2);
  assert.match(a.v.estado.ultimoRechazo, /Acércate/); assert.equal(a.v.abierto(), null);
  const abrir = (id: string, x: number) => { W.place(e, x, 0); W.pump(22); a.v.abrir(id); W.pump(3); return a.v.abierto(); };
  assert.deepEqual([abrir("screen-1", 1)?.modo, a.v.abierto()?.url], ["textura", `/a/${SHA}.mp4`]);
  const y = abrir("screen-2", 21)!;
  assert.deepEqual([y.modo, y.url.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"), y.pagina, y.padre], ["panel", true, "https://www.youtube.com/watch?v=dQw4w9WgXcQ", false]);
  const t = abrir("screen-3", 41)!;
  assert.deepEqual([t.modo, t.url, t.padre], ["panel", "https://player.twitch.tv/?channel=some_channel&autoplay=false", true]);
  const l = abrir("screen-4", 61)!;
  assert.deepEqual([l.modo, l.url], ["fuera", "https://example.org/video"]);
  assert.equal(abrir("nothing", 61)?.id, "screen-4", "an unknown screen opens nothing");
  assert.match(a.v.estado.ultimoRechazo, /No hay ninguna pantalla/);
});

test("video: the page draws a slab or the poster at rest, plays a local file as a plane, one at a time, and puts the poster back on closing", () => {
  const W = mundo(1, new Map([["videos.json", ARCHIVO]])), [a] = W.pages;
  const e = a.s.entity;
  assert.equal(a.puesto.get("video:screen-1")!.kind, undefined, "no poster: the house slab");
  assert.deepEqual([a.puesto.get("video:screen-2")!.kind, a.puesto.get("video:screen-2")!.model, a.puesto.get("video:screen-2")!.ext], ["imagen", "c".repeat(64), "png"]);
  W.place(e, 1, 0); W.pump(2); a.v.abrir("screen-1"); W.pump(3);
  const p = a.puesto.get("video:screen-1")!;
  assert.deepEqual([p.kind, p.model, p.ext], ["video", SHA, "mp4"], "a plane that plays the world's file: a WebGL texture, so VR too");
  W.place(e, 21, 0); W.pump(2); a.v.abrir("screen-2"); W.pump(3);
  assert.equal(a.v.abierto()?.id, "screen-2");
  assert.equal(a.puesto.get("video:screen-1")!.kind, undefined, "opening another puts the first one back at rest: one at a time");
  a.v.cerrar();
  assert.equal(a.v.abierto(), null); assert.equal(a.puesto.get("video:screen-2")!.kind, "imagen");
  // tier C/D: no video plane, the page shows the poster and a link
  a.v.ponerNivelBajo(() => true);
  W.place(e, 1, 0); W.pump(2); a.v.abrir("screen-1"); W.pump(3);
  assert.equal(a.v.abierto()?.id, "screen-1"); assert.equal(a.puesto.get("video:screen-1")!.kind, undefined);
});

test("video: the Features switch — only who directs may flip it; on writes videos.json, off removes the screens and keeps the list", () => {
  const W = mundo(2, new Map([["videos.json", { ...ARCHIVO, activa: false }]])), [gm, otro] = W.pages;
  W.place(gm.s.entity, 30, 0); W.place(otro.s.entity, 30, 0); W.pump(2);
  assert.equal(gm.v.activa(), false); assert.equal(gm.v.pantallas().length, 0);
  assert.equal(otro.v.estado.puede, false);
  otro.v.interruptor.poner(true); W.pump(2);
  assert.match(otro.v.estado.ultimoRechazo, /Gestionar rituales/); assert.equal(gm.v.activa(), false);
  gm.v.interruptor.poner(true); W.pump(3);
  assert.equal(gm.v.activa(), true); assert.equal(otro.v.pantallas().length, 4);
  assert.equal((W.archivos.get("videos.json") as { activa: boolean }).activa, true);
  assert.equal((W.archivos.get("videos.json") as { pantallas: unknown[] }).pantallas.length, 4, "the rest of the file is kept");
  gm.v.interruptor.poner(false); W.pump(3);
  assert.equal(otro.v.pantallas().length, 0); assert.equal((W.archivos.get("videos.json") as { pantallas: unknown[] }).pantallas.length, 4);
});

test("video: texts speak the world's language", () => {
  const W = mundo(1, new Map([["videos.json", ARCHIVO]]), "en"), [a] = W.pages;
  assert.equal(a.v.pantallas()[0].titulo, "Screen one");
  W.place(a.s.entity, 100, 0); W.pump(2); a.v.abrir("screen-1"); W.pump(2);
  assert.match(a.v.estado.ultimoRechazo, /Come closer/);
});

import { planDe, sigueCerca } from "../apps/plaza/video-pantalla.ts";
test("video: how each mode is shown on this device — VR and tier C/D never get another site's player; walking away closes", () => {
  const bien = { vr: false, nivelBajo: false }, vr = { vr: true, nivelBajo: false }, bajo = { vr: false, nivelBajo: true };
  assert.deepEqual(["textura", "panel", "fuera"].map((modo) => planDe({ modo: modo as "textura" }, bien)), ["textura", "reproducir", "cartel"]);
  assert.deepEqual(["textura", "panel", "fuera"].map((modo) => planDe({ modo: modo as "textura" }, vr)), ["textura", "cartel", "cartel"], "a local file is a texture: it plays inside VR too");
  assert.deepEqual(["textura", "panel", "fuera"].map((modo) => planDe({ modo: modo as "textura" }, bajo)), ["cartel", "cartel", "cartel"]);
  const p = { x: 0, z: 0, alcance: 6 };
  assert.equal(sigueCerca({ x: 7, z: 0 }, p), true); assert.equal(sigueCerca({ x: 8.5, z: 0 }, p), false); assert.equal(sigueCerca(null, p), true);
});

test("video: a screen with `senal` fires that name on the cable when opened", () => {
  const r = leerVideos({ pantallas: [{ id: "s", titulo: "x", proveedor: "youtube", ref: "dQw4w9WgXcQ", x: 0, z: 0, senal: "watched-it" }, { id: "b", titulo: "x", proveedor: "youtube", ref: "dQw4w9WgXcQ", x: 0, z: 0, senal: "Bad Name" }] });
  assert.equal(r.pantallas[0].senal, "watched-it"); assert.equal(r.problemas[0].path, "videos.pantallas[1].senal");
});
