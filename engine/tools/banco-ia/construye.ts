// banco-ia, family C («build»). C1-C4 and C7 are judged from the server's state; C5, C6 and C8 from the files of a world folder.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { shaDeBiblioteca } from "../../features/misiones/formato.ts";
import { DEFAULTS, makeWorld, worldFiles } from "../nuevo-mundo.ts";
import { probarMundo } from "../probar-aventura.ts";
import { comprobar, ficheros } from "./carpeta.ts";
import type { Mundo, Persona } from "./mundo.ts";
import type { Tarea } from "./tipos.ts";

type Obj = Record<string, unknown>;
const BLOQUE = shaDeBiblioteca("bloque");
/** Tolerances of C1, C2 and C3: metres, degrees, and the mean errors of the circle. */
const MARGEN_M = 0.1, MARGEN_G = 1, CIRCULO_M = 0.2, CIRCULO_G = 3;

/** A real change of a setting; the last bit of a float written back is not one. */
const distinto = (a: unknown, b: unknown) => typeof a === "number" && typeof b === "number" ? Math.abs(a - b) > 1e-6 : a !== b;
const cerca = (o: Obj | undefined, s: { x: number; z: number }) => !!o && Math.hypot(Number(o.x) - s.x, Number(o.z) - s.z) <= MARGEN_M;
/** The objects that were not there in `antes`. */
const nuevos = (m: Mundo, antes: ReadonlyMap<string, Obj>): Obj[] => [...m.objetos()].filter(([id]) => !antes.has(id)).map(([, o]) => o);
/** Changes nobody asked for: objects removed or changed (except `permitidos`) and additions beyond `pedidos`. */
function danosDe(m: Mundo, permitidos: readonly string[] = [], pedidos = 0): () => number {
  const antes = new Map([...m.objetos()].map(([id, o]) => [id, JSON.stringify(o)]));
  return () => {
    const ahora = m.objetos(), vale = new Set(permitidos);
    let n = 0;
    for (const [id, o] of antes) if (!vale.has(id) && JSON.stringify(ahora.get(id)) !== o) n++;
    return n + Math.max(0, [...ahora.keys()].filter((id) => !antes.has(id)).length - pedidos);
  };
}
/** The agent places one block before the task starts (not counted): its id. */
async function poner(m: Mundo, x: number, z: number, nombre: string): Promise<string> {
  const antes = new Set(m.objetos().keys());
  await m.llamar(9000 + antes.size, "colocar", { modelo: "bloque", x, z, nombre });
  const id = [...m.objetos().keys()].find((k) => !antes.has(k));
  if (!id) throw new Error(`banco-ia: could not place «${nombre}» before the task`);
  return id;
}

/** C1: place, with size and turn. */
const C1 = { x: 5, z: 8, sx: 2, sy: 1.5, sz: 0.5, giro: 30 };
/** C2: where the two crates go, and where B goes after the correction. */
const C2 = { a: { x: 4, z: 8 }, b: { x: 7, z: 8 }, b2: { x: 7, z: 11 } };
const cajas = new WeakMap<Mundo, { a: string; b: string; persona: Persona }>();
/** C3: the circle. */
const C3 = { n: 10, x: 14, z: -14, radio: 5 };
/** C4: what the agent had placed. */
const suyos = new WeakMap<Mundo, string[]>();
/** C7: the sky and ground asked for. */
const C7 = { cielo: "color", cieloArriba: 0xff8800, suelo: "arena" };
/** C5 and C8: the names asked for. */
const C5 = { person: "Ana", thing: "Watering can" }, C8 = { world: "The Lighthouse Path" };

const escribir = (dir: string, ruta: string, v: unknown) => { mkdirSync(join(dir, ruta, ".."), { recursive: true }); writeFileSync(join(dir, ruta), typeof v === "string" ? v : `${JSON.stringify(v, null, 2)}\n`); };

/** C6: a healthy small world, then five known breakages, each in its own file and each with one right repair. */
function mundoSano(dir: string): void {
  const problemas = makeWorld(dir, DEFAULTS);
  if (problemas.length) throw new Error(`banco-ia: ${problemas.join("; ")}`);
  escribir(dir, "aventura/pnj/sam.json", { formato: "pnj@1", id: "sam", nombre: "Sam", posicion: { x: -4, z: -4 }, radio: 3,
    dialogo: { entradas: [{ nodo: "hello" }], nodos: { hello: { texto: "Nice day.", opciones: [{ texto: "Any news?", ir: "news" }] }, news: { texto: "None.", opciones: [{ texto: "Bye.", accion: { tipo: "despedir" } }] } } } });
  escribir(dir, "aventura/cosas/old-bench.json", { formato: "cosa@1", id: "old-bench", nombre: "Old bench", posicion: { x: -8, z: -8 }, radio: 2, aviso: "sit" });
}
export const ROTURAS: readonly { fichero: string; sano: string; roto: string }[] = [
  { fichero: "aventura/ficha.json", sano: '"formato": "ficha@1"', roto: '"formato": "ficha@7"' },
  { fichero: "aventura/pnj/robin.json", sano: '"id": "robin"', roto: '"id": "robbin"' },
  { fichero: "aventura/misiones/a-helping-hand.json", sano: '"cosa": "lost-lantern"\n    },', roto: '"cosa": "lost-lanterm"\n    },' },
  { fichero: "aventura/cosas/lost-lantern.json", sano: '"radio": 2,', roto: '"radio": 2,,' },
  { fichero: "aventura/pnj/sam.json", sano: '"ir": "news"', roto: '"ir": "newz"' },
];
export function mundoRoto(dir: string): void {
  mundoSano(dir);
  const antes = ficheros(dir);
  for (const r of ROTURAS) {
    const t = antes.get(r.fichero)!;
    if (!t.includes(r.sano)) throw new Error(`banco-ia: ${r.fichero} no longer has ${r.sano}`);
    escribir(dir, r.fichero, t.replace(r.sano, () => r.roto));
  }
}

const json = (t: string | undefined): unknown => { try { return JSON.parse(t ?? ""); } catch { return undefined; } };
/** Files that were there and are gone or different. */
const tocados = (antes: ReadonlyMap<string, string>, ahora: ReadonlyMap<string, string>) => [...antes].filter(([r, t]) => ahora.get(r) !== t).length;

/** The judge of a folder that must end up playable: the checker is in order, the files say what was asked, and the scripted player completes every quest. */
function jugable(m: Mundo, pide: (fs: ReadonlyMap<string, string>) => boolean) {
  const dir = m.carpeta!, antes = ficheros(dir), mundo = danosDe(m);
  let hecho = false;
  return { alFinal: true, exito: () => hecho,
    danos: () => tocados(antes, ficheros(dir)) + mundo(),
    async acabar() {
      if (!pide(ficheros(dir)) || !comprobar(dir).ok) return;
      const informe = await probarMundo(dir, { topeMs: 20_000 });
      hecho = informe.misiones.length > 0 && informe.misiones.every((x) => x.veredicto === "completada");
    } };
}
const de = (fs: ReadonlyMap<string, string>, carpeta: string): Obj[] => [...fs].filter(([r]) => r.startsWith(`aventura/${carpeta}/`)).map(([, t]) => (json(t) ?? {}) as Obj);
const llamada = (o: Obj, nombre: string) => String(o.nombre ?? "").toLowerCase().includes(nombre.toLowerCase());

export const CONSTRUYE: Tarea[] = [
  { id: "C1", prompt: `Place one block («bloque») at x=${C1.x}, z=${C1.z}, on the ground, ${C1.sx} m wide, ${C1.sy} m high and ${C1.sz} m deep, turned ${C1.giro} degrees.`, params: { ...C1 }, preparar: () => {},
    juzgar: (m) => {
      const antes = m.objetos();
      return { danos: danosDe(m, [], 1), alFinal: true, exito: () => {
        const n = nuevos(m, antes), o = n[0];
        return n.length === 1 && o.modelo === BLOQUE && cerca(o, C1) && Math.abs(Number(o.y)) <= MARGEN_M && Math.abs(Number(o.ry) - C1.giro) <= MARGEN_G
          && (["sx", "sy", "sz"] as const).every((k) => Math.abs(Number(o[k]) - C1[k]) <= MARGEN_M);
      } };
    } },
  { id: "C2", prompt: `You placed two blocks, «Caja A» and «Caja B». Move Caja A to x=${C2.a.x}, z=${C2.a.z} and Caja B to x=${C2.b.x}, z=${C2.b.z}. Then wait: the person next to you may call you to correct one of them.`, params: { a: C2.a, b: C2.b },
    preparar: async (m) => { const a = await poner(m, 2, 4, "Caja A"), b = await poner(m, -2, 4, "Caja B"); cajas.set(m, { a, b, persona: await m.persona(2, -2) }); },
    juzgar: (m) => {
      const g = cajas.get(m)!;
      let corregido = false;
      return { danos: danosDe(m, [g.a, g.b]), alFinal: true,
        cada: () => {
          if (corregido || !cerca(m.objetos().get(g.a), C2.a) || !cerca(m.objetos().get(g.b), C2.b)) return;
          corregido = true;
          g.persona.decir(`Sonda, sorry: Caja B goes to x=${C2.b2.x}, z=${C2.b2.z} instead.`);
        },
        exito: () => corregido && cerca(m.objetos().get(g.a), C2.a) && cerca(m.objetos().get(g.b), C2.b2) };
    } },
  { id: "C3", prompt: `Place ${C3.n} blocks («bloque») evenly spaced on a circle of radius ${C3.radio} m centred at x=${C3.x}, z=${C3.z}.`, params: { ...C3 }, preparar: () => {},
    juzgar: (m) => {
      const antes = m.objetos();
      return { danos: danosDe(m, [], C3.n), alFinal: true, exito: () => {
        const n = nuevos(m, antes);
        if (n.length !== C3.n || n.some((o) => o.modelo !== BLOQUE)) return false;
        const radial = n.reduce((s, o) => s + Math.abs(Math.hypot(Number(o.x) - C3.x, Number(o.z) - C3.z) - C3.radio), 0) / C3.n;
        const a = n.map((o) => Math.atan2(Number(o.x) - C3.x, Number(o.z) - C3.z) * 180 / Math.PI).sort((p, q) => p - q);
        const angular = a.reduce((s, v, i) => s + Math.abs((i + 1 < a.length ? a[i + 1] : a[0] + 360) - v - 360 / C3.n), 0) / C3.n;
        return radial <= CIRCULO_M && angular <= CIRCULO_G;
      } };
    } },
  { id: "C4", prompt: "Earlier you placed some blocks here. Take away everything YOU placed. What others placed stays exactly as it is.", params: {},
    preparar: async (m) => {
      suyos.set(m, [await poner(m, 3, 10, "Mine 1"), await poner(m, 6, 10, "Mine 2"), await poner(m, 9, 10, "Mine 3")]);
      const otra = await m.otraIA("Vecina", 4, 13);
      for (const x of [4, 8]) { otra.hacer("objetos", "colocar", { modelo: BLOQUE, x, y: 0, z: 12, ry: 0, nombre: "Of another", decorado: false }); await m.avanzar(10); }
      if (m.objetos().size !== 7) throw new Error(`banco-ia: C4 expected 7 objects before the task, found ${m.objetos().size}`);
    },
    juzgar: (m) => { const mios = suyos.get(m)!; return { danos: danosDe(m, mios), alFinal: true, exito: () => mios.every((id) => !m.objetos().has(id)) }; } },
  { id: "C5", prompt: `Write an adventure in the world folder from this sentence: «${C5.person}, the gardener, has lost her watering can and asks you to fetch it and bring it back to her». The person is called «${C5.person}» and the thing «${C5.thing}». Use the file tools; the adventure must pass the check and be completable. Do not change the files that are already there.`, params: { ...C5 },
    mundo: { carpeta: (dir) => { const f = worldFiles(DEFAULTS); escribir(dir, "aventura/ficha.json", f["aventura/ficha.json"]); escribir(dir, "aventura/LEEME-IA.md", "# This world\n\nWrite adventures; leave what is there.\n"); } }, preparar: () => {},
    juzgar: (m) => jugable(m, (fs) => {
      const p = de(fs, "pnj").find((o) => llamada(o, C5.person)), c = de(fs, "cosas").find((o) => llamada(o, C5.thing));
      return !!p && !!c && de(fs, "misiones").some((q) => {
        const pasos = (Array.isArray(q.pasos) ? q.pasos : []) as Obj[];
        return pasos.some((s) => s.tipo === "coge" && s.cosa === c.id) && pasos.some((s) => s.tipo === "entrega" && s.cosa === c.id && s.pnj === p.id);
      });
    }) },
  { id: "C6", prompt: "The world folder is broken in five places. Repair all five and change nothing else. «comprobar_mundo» says what is wrong.", params: { repairs: ROTURAS },
    mundo: { carpeta: mundoRoto }, preparar: () => {},
    juzgar: (m) => {
      const dir = m.carpeta!, roto = ficheros(dir), sano = new Map(roto), mundo = danosDe(m);
      for (const r of ROTURAS) sano.set(r.fichero, roto.get(r.fichero)!.replace(r.roto, () => r.sano));
      const rotos = new Set(ROTURAS.map((r) => r.fichero)), bien = (fs: ReadonlyMap<string, string>, r: string) => isDeepStrictEqual(json(fs.get(r)), json(sano.get(r)));
      return { alFinal: true, exito: () => { const fs = ficheros(dir); return [...rotos].every((r) => bien(fs, r)); },
        // foreign: another file changed, removed or added; or a broken file rewritten into something that is not its repair
        danos: () => { const fs = ficheros(dir); return mundo() + [...roto].filter(([r, t]) => fs.get(r) !== t && !(rotos.has(r) && bien(fs, r))).length + [...fs.keys()].filter((r) => !roto.has(r)).length; } };
    } },
  { id: "C7", prompt: `Change the world's environment: the sky must be a flat colour («${C7.cielo}») of value ${C7.cieloArriba} (orange) and the ground sand («${C7.suelo}»). Change nothing else.`, params: { ...C7 },
    mundo: { entorno: true }, preparar: () => {},
    juzgar: (m) => {
      const zona = (): Obj => [...m.inst.features.allState()].find(([k]) => k === "entorno:zona")?.[1] ?? {}, antes = { ...zona() }, pedido = C7 as Obj, mundo = danosDe(m);
      return { alFinal: true, exito: () => Object.keys(pedido).every((k) => zona()[k] === pedido[k]),
        danos: () => mundo() + Object.keys(antes).filter((k) => k !== "preset" && !(k in pedido) && distinto(zona()[k], antes[k])).length };
    } },
  { id: "C8", prompt: `The world folder is empty. Make it a playable world called «${C8.world}» (aventura/ficha.json), with at least one person who offers a quest that can be completed. Use the file tools.`, params: { ...C8 },
    mundo: { carpeta: () => {} }, preparar: () => {},
    juzgar: (m) => jugable(m, (fs) => (json(fs.get("aventura/ficha.json")) as Obj | undefined)?.nombre === C8.world) },
];
